import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { UploadCloud, CheckCircle2, FileUp, ArrowRight, ShieldCheck } from 'lucide-react';

import { API_URL } from '../config';
import { getLocalSession, saveLocalSession } from '../utils/storage';

export function DocumentUpload() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [formName, setFormName] = useState('your certificate application');
  const [responses, setResponses] = useState({});
  const [validationError, setValidationError] = useState('');
  const [validationResult, setValidationResult] = useState(null);

  const extractExpectedFields = (resp) => {
    let expectedName = '';
    let expectedId = '';
    Object.entries(resp || {}).forEach(([question, answer]) => {
      const q = (question || '').toLowerCase();
      if (!expectedName && (q.includes('full name') || q.includes('applicant') || q.includes('legal name') || q.includes('name'))) {
        expectedName = answer || '';
      }
      if (!expectedId && (q.includes('aadhaar') || q.includes('aadhar') || q.includes('id') || q.includes('voter'))) {
        expectedId = answer || '';
      }
    });
    return { expectedName, expectedId };
  };

  useEffect(() => {
    if (!sessionId) return;
    axios.get(`${API_URL}/session/${sessionId}`, { timeout: 3000 })
      .then(res => {
        if (res.data?.form_name) setFormName(res.data.form_name);
        if (res.data?.responses) setResponses(res.data.responses);
      })
      .catch(() => {
        const saved = getLocalSession(sessionId);
        if (saved?.form_name) setFormName(saved.form_name);
        if (saved?.responses) setResponses(saved.responses);
      });
  }, [sessionId]);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file || !sessionId) return;
    setUploading(true);
    setValidationError('');
    setValidationResult(null);
    
    const formData = new FormData();
    formData.append('session_id', sessionId);
    formData.append('document_type', 'ID_PROOF');
    formData.append('file', file);

    try {
      const res = await axios.post(`${API_URL}/upload-document`, formData, { timeout: 60000 });
      if (res.data?.error) {
        setValidationError((res.data.validation?.mismatches || []).join(' ') || res.data.error);
        setValidationResult(res.data.validation || null);
        setUploading(false);
        return;
      }
      if (res.data.status === 'pending_payment') {
        setValidationResult(res.data.validation || null);
        navigate(`/pay/${sessionId}`);
      } else {
        alert("Document uploaded successfully.");
        setFile(null);
        setUploading(false);
      }
    } catch (err) {
      console.warn("Document validation/upload failed:", err.message);
      setValidationError(err.response?.data?.detail || 'Could not validate your document right now. Please try again.');
      setUploading(false);
    }
  };

  const { expectedName, expectedId } = extractExpectedFields(responses);

  return (
    <div className="page-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
      <div className="card" style={{ maxWidth: '520px', width: '100%', textAlign: 'center' }}>
        
        <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(16, 163, 127, 0.1)', color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
          <FileUp size={24} />
        </div>
        
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '8px' }}>Document Verification</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '24px' }}>
          Upload one clear supporting document for your <strong style={{ color: 'var(--text-primary)' }}>{formName}</strong> application.
        </p>

        <div style={{ background: 'rgba(16, 163, 127, 0.08)', border: '1px solid rgba(16, 163, 127, 0.25)', borderRadius: '8px', padding: '14px 16px', marginBottom: '24px', textAlign: 'left' }}>
          <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '8px', color: 'var(--text-primary)' }}>
            Accepted document types
          </div>
          <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.7 }}>
            <li>Aadhaar Card</li>
            <li>Voter ID Card</li>
            <li>Ration Card</li>
            <li>Other government-issued address or identity proof</li>
          </ul>
          <div style={{ marginTop: '8px', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
            The document should be clear, readable, and belong to the applicant.
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '14px 16px', marginBottom: '20px', textAlign: 'left' }}>
          <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '8px', color: 'var(--text-primary)' }}>
            Document-first verification
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '10px' }}>
            Expected name: <strong style={{ color: 'var(--text-primary)' }}>{expectedName || 'Not captured in form'}</strong>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '10px' }}>
            Expected ID: <strong style={{ color: 'var(--text-primary)' }}>{expectedId || 'Not captured in form'}</strong>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Upload the document image. The server will read its name and Aadhaar/ID number with OCR, then compare them with your spoken answers.
          </div>
          {validationError && (
            <div style={{ marginTop: '10px', fontSize: '0.8rem', color: '#fca5a5' }}>{validationError}</div>
          )}
          {validationResult?.matched && (
            <div style={{ marginTop: '10px', fontSize: '0.8rem', color: 'var(--accent)' }}>Document details matched the speech-filled form.</div>
          )}
        </div>

        <div 
          style={{ 
            border: '2px dashed var(--border-color)', 
            padding: '36px 20px', 
            borderRadius: '12px', 
            marginBottom: '24px',
            backgroundColor: 'var(--bg-input)',
            cursor: 'pointer',
            transition: 'border-color 0.2s ease'
          }}
          onClick={() => document.getElementById('doc-upload').click()}
        >
          <input 
            type="file" 
            id="doc-upload" 
            style={{ display: 'none' }} 
            onChange={handleFileChange}
            accept="image/png,image/jpeg,image/webp"
          />
          
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
            {file ? (
              <CheckCircle2 size={36} color="var(--accent)" />
            ) : (
              <UploadCloud size={36} color="var(--text-secondary)" />
            )}
            
            <div style={{ fontWeight: 600, fontSize: '0.95rem', color: file ? 'var(--accent)' : 'var(--text-primary)' }}>
              {file ? file.name : "Click or Drag & Drop file here"}
            </div>
            
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Supports PNG or JPG up to 10MB
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', marginBottom: '24px', fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'left' }}>
          <ShieldCheck size={20} color="var(--accent)" style={{ flexShrink: 0 }} />
          <span>Local document processing complies with government privacy standards.</span>
        </div>

        <div style={{ display: 'flex', gap: '12px', marginTop: '12px' }}>
          <button 
            className="btn btn-secondary" 
            onClick={() => navigate(`/review/${sessionId}`)}
            style={{ flex: 1, padding: '12px' }}
          >
            Review Filled Form
          </button>
          
          <button 
            className="btn btn-primary" 
            disabled={!file || uploading} 
            onClick={handleUpload}
            style={{ flex: 2, padding: '12px' }}
          >
            {uploading ? "Verifying with OCR..." : (
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                Upload & Pay <ArrowRight size={16} />
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
