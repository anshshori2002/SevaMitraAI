import json
import requests
import whisper
import os

# Append FFmpeg to PATH programmatically so VS Code doesn't need a full restart
#FFMPEG_PATH = r"C:\Users\ankit\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.0-full_build\bin"
#os.environ["PATH"] += os.pathsep + FFMPEG_PATH

OLLAMA_URL = "http://localhost:11434/api/generate"
LLAMA_MODEL = "llama3.2"
WHISPER_MODEL = "base"

SUPPORTED_FORMS = {
    "income certificate": [
        "What is your full legal name as per government records?",
        "What is your father's or husband's name?",
        "What is your annual family income from all sources in Rupees?",
        "What is your permanent residential address and district?"
    ],
    "caste certificate": [
        "What is the applicant's full legal name?",
        "Which caste or community category are you applying for?",
        "What is your father's name and native village or district?",
        "What is your permanent residential address with Pincode?"
    ],
    "domicile certificate": [
        "What is your full name as per Aadhaar?",
        "How many years have you been continuously residing in this state?",
        "What is your current permanent residential address?",
        "What is your Aadhaar Card number or Voter ID?"
    ],
    "solvency certificate": [
        "What is the full name of the property owner or applicant?",
        "What is the total solvency guarantee valuation amount in Rupees?",
        "What are the property details and survey numbers?",
        "What is your permanent address and contact number?"
    ]
}

def find_supported_form(text: str):
    normalized_text = " ".join(text.lower().split())
    for form_name in SUPPORTED_FORMS:
        if form_name in normalized_text:
            return form_name.title()
    return None

def fallback_questions(form_name: str) -> list:
    return SUPPORTED_FORMS.get(form_name.lower(), [])

# Load Whisper lazily to avoid blocking startup
_whisper_model = None

def get_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        print("Loading Whisper model...")
        _whisper_model = whisper.load_model(WHISPER_MODEL)
    return _whisper_model

def ask_llama(prompt: str) -> str:
    print("Using local Llama 3.2 through Ollama...")
    payload = {
        "model": LLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": 0.2}
    }
    
    try:
        response = requests.post(OLLAMA_URL, json=payload, timeout=60)
        response.raise_for_status()
        result = response.json()
        if isinstance(result, dict) and isinstance(result.get("response"), str):
            return result["response"]
        raise ValueError("Unexpected Ollama response format")
    except Exception as e:
        print(f"Local Llama 3.2 request failed. No questions generated. Error: {e}")
        return "[]"

def generate_questions(form_name: str) -> list:
    prompt = f"""
You are an intelligent assistant that helps people fill government forms in India.

The user wants to fill this form:
FORM NAME: {form_name}

Your task is to determine what information should be collected from the user in order to fill this form.
Generate the questions that should be asked to the user.

IMPORTANT RULES:
1. Ask only information relevant to this form.
2. Do not ask unnecessary questions.
3. Avoid duplicate questions.
4. Questions must be simple and easy for an ordinary person to understand.
5. Ask one piece of information per question whenever possible.
6. Include important personal, address, family, financial, employment or other information only if relevant to the form.
7. Do not provide explanations.
8. Do not provide answers.
9. Do not provide markdown.
10. Return ONLY a valid JSON array.
11. Every item in the array must be a string.

Example:
[
    "What is your full name?",
    "What is your father's name?",
    "What is your date of birth?"
]

Now generate the questions for:
{form_name}
"""
    response = ask_llama(prompt)
    response = response.strip()
    if response.startswith("```json"):
        response = response[7:]
    elif response.startswith("```"):
        response = response[3:]
    if response.endswith("```"):
        response = response[:-3]
    response = response.strip()
    
    try:
        questions = json.loads(response)
        if not isinstance(questions, list):
            return []
        return questions
    except json.JSONDecodeError:
        print(f"Failed to parse JSON: {response}")
        return []

def speech_to_english(audio_file_path: str) -> str:
    model = get_whisper_model()
    result = model.transcribe(
        audio_file_path,
        task="translate",
        language=None,
        fp16=False
    )
    return result["text"].strip()
