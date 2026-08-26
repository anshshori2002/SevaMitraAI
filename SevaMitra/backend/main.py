from fastapi import FastAPI, UploadFile, File, Depends, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import Optional
import shutil
import os
import uuid
import json
import re
import io

try:
    import pytesseract
    from PIL import Image
except ImportError:
    pytesseract = None

if pytesseract is not None:
    tesseract_executable = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
    if os.path.exists(tesseract_executable):
        pytesseract.pytesseract.tesseract_cmd = tesseract_executable

from backend.db import get_db, FormSession, PaymentMock, Document
from backend.ai_service import speech_to_english, generate_questions, fallback_questions, find_supported_form, ask_llama

from pydantic import BaseModel

app = FastAPI(title="SevaMitraAI Backend")

class FormSelectionRequest(BaseModel):
    session_id: str
    form_name: str
    language: Optional[str] = None

class ProcessTextRequest(BaseModel):
    session_id: str
    text: str
    question_index: Optional[int] = None
    language: Optional[str] = None

class LoginRequest(BaseModel):
    phone: str

class UpdateResponseRequest(BaseModel):
    session_id: str
    question: str
    new_value: str

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs("uploads", exist_ok=True)

def _normalize_text(value: str) -> str:
    return " ".join((value or "").strip().lower().split())

def _normalize_id(value: str) -> str:
    return re.sub(r"[^a-zA-Z0-9]", "", value or "").lower()

def _extract_expected_fields(responses: dict) -> dict:
    expected_name = None
    expected_id = None
    for question, answer in (responses or {}).items():
        q = (question or "").lower()
        if not expected_name and any(k in q for k in ["full name", "applicant", "legal name", "name"]):
            expected_name = answer
        if not expected_id and any(k in q for k in ["aadhaar", "aadhar", "id", "voter"]):
            expected_id = answer
    return {"name": expected_name or "", "id": expected_id or ""}

def _read_document_fields(file_bytes: bytes, filename: str) -> dict:
    if pytesseract is None:
        raise HTTPException(status_code=503, detail="OCR is not installed on the server.")
    if filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Please upload a clear Aadhaar or ID image in JPG or PNG format.")
    try:
        text = pytesseract.image_to_string(Image.open(io.BytesIO(file_bytes)))
    except pytesseract.pytesseract.TesseractNotFoundError:
        raise HTTPException(status_code=503, detail="Tesseract OCR engine is missing. Install Tesseract and add tesseract.exe to PATH.")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read the document image: {exc}")

    id_matches = re.findall(r"(?:\d[ -]?){12}", text)
    document_id = re.sub(r"\D", "", id_matches[0]) if id_matches else ""
    return {"text": text.strip(), "id": document_id}

@app.post("/api/login")
def login(req: LoginRequest):
    # Mock login, in a real app this would verify OTP
    return {"user_id": req.phone, "token": f"mock_token_{req.phone}"}

@app.post("/api/session")
def create_session(db: Session = Depends(get_db)):
    session_id = str(uuid.uuid4())
    new_session = FormSession(session_id=session_id)
    db.add(new_session)
    db.commit()
    db.refresh(new_session)
    return {"session_id": session_id}

@app.get("/api/resume-session/{session_id}")
def resume_session(session_id: str, db: Session = Depends(get_db)):
    session = db.query(FormSession).filter(FormSession.session_id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return {
        "session_id": session.session_id,
        "form_name": session.form_name,
        "questions": session.questions,
        "responses": session.responses or {},
        "status": session.status,
        "tracking_id": session.tracking_id
    }

@app.get("/api/session/{session_id}")
def get_session(session_id: str, db: Session = Depends(get_db)):
    session = db.query(FormSession).filter(FormSession.session_id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return {
        "session_id": session.session_id,
        "form_name": session.form_name,
        "questions": session.questions,
        "responses": session.responses or {},
        "status": session.status,
        "tracking_id": session.tracking_id
    }

@app.post("/api/update-response")
def update_response(req: UpdateResponseRequest, db: Session = Depends(get_db)):
    session = db.query(FormSession).filter(FormSession.session_id == req.session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    responses = dict(session.responses or {})
    responses[req.question] = req.new_value
    session.responses = responses
    db.commit()
    return {"message": "Field updated successfully", "responses": session.responses}

@app.get("/api/applications")
def get_all_applications(db: Session = Depends(get_db)):
    sessions = db.query(FormSession).order_by(FormSession.id.desc()).all()
    return [
        {
            "id": s.id,
            "session_id": s.session_id,
            "tracking_id": s.tracking_id,
            "form_name": s.form_name,
            "status": s.status,
            "responses": s.responses or {},
            "questions": s.questions or [],
            "answers_count": len(s.responses) if s.responses else 0,
            "total_questions": len(s.questions) if s.questions else 0
        }
        for s in sessions if s.form_name
    ]

@app.post("/api/process-audio")
async def process_audio(
    session_id: str = Form(...),
    step: str = Form(...), # 'form_selection', 'answer_question'
    question_index: Optional[int] = Form(None),
    language: Optional[str] = Form(None),
    audio: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    session = db.query(FormSession).filter(FormSession.session_id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    temp_audio_path = f"uploads/{uuid.uuid4()}.wav"
    with open(temp_audio_path, "wb") as buffer:
        shutil.copyfileobj(audio.file, buffer)

    try:
        translated_text = speech_to_english(temp_audio_path, language=language)
    finally:
        if os.path.exists(temp_audio_path):
            os.remove(temp_audio_path)

    if not translated_text:
        return {"error": "Could not understand audio. Please try again."}

    if step == "form_confirmation":
        return {"translated_text": translated_text}

    if step == "form_selection":
        supported_form = find_supported_form(translated_text)
        form_name = supported_form or translated_text
        questions = fallback_questions(form_name, language=language) if supported_form else generate_questions(form_name, language=language)
        if supported_form == "Income Certificate" and not any("aadhaar" in question.lower() or "आधार" in question for question in questions):
            questions.append("What is your Aadhaar Card number or Voter ID?")

        if not questions:
            return {
                "error": "I heard your words, but I could not prepare this form. Please speak the form name again.",
                "translated_text": translated_text
            }
        
        session.form_name = form_name
        session.questions = questions
        session.responses = {}
        db.commit()
        return {"form_name": form_name, "questions": questions, "translated_text": translated_text}
    
    elif step == "answer_question":
        if question_index is None or not session.questions or question_index >= len(session.questions):
            return {"error": "Invalid question index"}
        
        question = session.questions[question_index]
        responses = dict(session.responses or {})
        responses[question] = translated_text
        session.responses = responses
        
        # Complete by question position so duplicate generated question text
        # cannot prevent the final question from completing the form.
        if question_index == len(session.questions) - 1:
            session.status = "pending_docs"
            # Create mock payment in advance for the next step
            existing_payment = db.query(PaymentMock).filter(PaymentMock.session_id == session_id).first()
            if not existing_payment:
                mock_payment = PaymentMock(session_id=session_id, amount=150)
                db.add(mock_payment)
            
        db.commit()
        return {"question": question, "answer": translated_text, "status": session.status}

@app.post("/api/select-form")
async def select_form(
    request: FormSelectionRequest,
    db: Session = Depends(get_db)
):
    session = db.query(FormSession).filter(FormSession.session_id == request.session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
        
    supported_form = find_supported_form(request.form_name)
    questions = fallback_questions(supported_form or request.form_name, language=request.language) if supported_form else generate_questions(request.form_name, language=request.language)
    if supported_form == "Income Certificate" and not any("aadhaar" in question.lower() or "आधार" in question for question in questions):
        questions.append("What is your Aadhaar Card number or Voter ID?")
    session.form_name = request.form_name
    session.questions = questions
    session.responses = {}
    db.commit()
    return {"form_name": request.form_name, "questions": questions}

@app.post("/api/process-text")
async def process_text(
    request: ProcessTextRequest,
    db: Session = Depends(get_db)
):
    session = db.query(FormSession).filter(FormSession.session_id == request.session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if not session.form_name:
        form_name = request.text
        questions = generate_questions(form_name, language=request.language)
        session.form_name = form_name
        session.questions = questions
        session.responses = {}
        db.commit()
        return {"form_name": form_name, "questions": questions, "status": session.status}

    if request.question_index is None or not session.questions or request.question_index >= len(session.questions):
        return {"error": "Invalid question index"}

    question = session.questions[request.question_index]
    responses = dict(session.responses or {})
    responses[question] = request.text
    session.responses = responses

    if request.question_index == len(session.questions) - 1:
        session.status = "pending_docs"
        existing_payment = db.query(PaymentMock).filter(PaymentMock.session_id == session.session_id).first()
        if not existing_payment:
            mock_payment = PaymentMock(session_id=session.session_id, amount=150)
            db.add(mock_payment)

    db.commit()
    return {"question": question, "answer": request.text, "status": session.status}

@app.post("/api/upload-document")
async def upload_document(
    session_id: str = Form(...),
    document_type: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    session = db.query(FormSession).filter(FormSession.session_id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
        
    file_path = f"uploads/{session_id}_{document_type}_{file.filename}"
    file_bytes = await file.read()
    with open(file_path, "wb") as buffer:
        buffer.write(file_bytes)
        
    expected = _extract_expected_fields(session.responses or {})
    document_fields = _read_document_fields(file_bytes, file.filename or "")
    ocr_text = _normalize_text(document_fields["text"])
    mismatches = []

    if expected["name"]:
        name_expected = _normalize_text(expected["name"])
        if name_expected not in ocr_text:
            mismatches.append("Name spoken in the form was not found on the uploaded document.")

    if expected["id"]:
        id_expected = _normalize_id(expected["id"])
        id_doc = _normalize_id(document_fields["id"])
        if not id_doc:
            mismatches.append("No Aadhaar/Voter ID number could be read from the uploaded document.")
        elif id_expected != id_doc:
            mismatches.append("ID/Aadhaar number in document does not match the filled form.")

    is_valid = 0 if mismatches else 1
    doc = Document(session_id=session_id, document_type=document_type, file_path=file_path, is_valid=is_valid)
    db.add(doc)

    if mismatches:
        session.status = "pending_docs"
        db.commit()
        return {
            "error": "Document validation failed",
            "status": session.status,
            "validation": {
                "matched": False,
                "mismatches": mismatches,
                "expected": expected,
                "document_fields": {"id": document_fields["id"], "ocr_text": document_fields["text"]},
            }
        }

    # Check if we have enough docs (assume 1 for MVP)
    docs_count = db.query(Document).filter(Document.session_id == session_id, Document.is_valid == 1).count()
    if docs_count >= 1:
        session.status = "pending_payment"
        
    db.commit()
    
    return {
        "message": "Document uploaded and verified successfully",
        "path": file_path,
        "status": session.status,
        "validation": {"matched": True, "document_fields": {"id": document_fields["id"]}}
    }

@app.post("/api/pay")
async def mock_payment(
    session_id: str = Form(...),
    db: Session = Depends(get_db)
):
    payment = db.query(PaymentMock).filter(PaymentMock.session_id == session_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="No pending payment found")
        
    session = db.query(FormSession).filter(FormSession.session_id == session_id).first()
    
    payment.status = "paid"
    session.status = "completed"
    session.tracking_id = f"TRK-{str(uuid.uuid4())[:8].upper()}"
    
    db.commit()
    return {"message": "Payment successful", "tracking_id": session.tracking_id}

@app.get("/api/track-status/{tracking_id}")
def track_status(tracking_id: str, db: Session = Depends(get_db)):
    session = db.query(FormSession).filter(FormSession.tracking_id == tracking_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Application not found")
        
    return {
        "form_name": session.form_name,
        "status": session.status,
        "submitted_at": "2026-08-24" # Mock date
    }

@app.get("/api/dashboard/stats")
def get_dashboard_stats(db: Session = Depends(get_db)):
    total_sessions = db.query(FormSession).count()
    completed_sessions = db.query(FormSession).filter(FormSession.status == "completed").count()
    pending_sessions = total_sessions - completed_sessions
    
    # Get payments
    total_revenue = db.query(PaymentMock).filter(PaymentMock.status == "paid").count() * 150
    
    # recent forms
    recent = db.query(FormSession).order_by(FormSession.id.desc()).limit(10).all()
    recent_data = [{"id": s.id, "session_id": s.session_id, "form_name": s.form_name, "status": s.status} for s in recent]
    
    return {
        "total_forms": total_sessions,
        "completed": completed_sessions,
        "pending": pending_sessions,
        "revenue": total_revenue,
        "recent_forms": recent_data
    }

