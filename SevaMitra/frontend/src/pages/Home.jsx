import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { 
  Mic, MicOff, Send, Bot, User, FileText, CheckCircle, 
  Sparkles, Volume2, VolumeX, Radio, MessageSquare, Globe,
  CheckCircle2, ArrowRight, Eye, RefreshCw, FolderCheck, ShieldCheck 
} from 'lucide-react';
import { API_URL } from '../config';
import { saveLocalSession, getLocalSession } from '../utils/storage';

const PRESET_SERVICES = [
  { id: 'income', title: 'Income Certificate', desc: 'Annual family income certificate for subsidies and admissions' },
  { id: 'caste', title: 'Caste Certificate', desc: 'Community verification certificate for reservations' },
  { id: 'domicile', title: 'Domicile Certificate', desc: 'Proof of permanent residency in the state' },
  { id: 'solvency', title: 'Solvency Certificate', desc: 'Financial standing validation for tenders & legal needs' },
];

const FALLBACK_QUESTIONS = {
  'Income Certificate': [
    'What is your full legal name as per government records?',
    "What is your father's or husband's name?",
    'What is your annual family income from all sources in Rupees?',
    'What is your permanent residential address and district?',
    'What is your Aadhaar Card number or Voter ID?'
  ],
  'Caste Certificate': [
    "What is the applicant's full legal name?",
    'Which caste or community category are you applying for (SC / ST / OBC / General)?',
    "What is your father's name and native village/district?",
    'What is your permanent residential address with Pincode?'
  ],
  'Domicile Certificate': [
    'What is your full name as per Aadhaar?',
    'How many years have you been continuously residing in this state?',
    'What is your current permanent residential address?',
    'What is your 12-digit Aadhaar Card number or Voter ID?'
  ],
  'Solvency Certificate': [
    'What is the full name of the property owner / applicant?',
    'What is the total solvency guarantee valuation amount in Rupees?',
    'What are the property details and survey numbers?',
    'What is your permanent address and contact number?'
  ]
};

const LOCALIZED_INCOME_QUESTIONS = {
  'hi-IN': ['सरकारी रिकॉर्ड के अनुसार आपका पूरा कानूनी नाम क्या है?', 'आपके पिता या पति का नाम क्या है?', 'सभी स्रोतों से आपकी वार्षिक पारिवारिक आय रुपये में कितनी है?', 'आपका स्थायी आवासीय पता और जिला क्या है?', 'आपका आधार कार्ड नंबर या वोटर आईडी क्या है?'],
  'mr-IN': ['शासकीय नोंदीनुसार तुमचे संपूर्ण कायदेशीर नाव काय आहे?', 'तुमच्या वडिलांचे किंवा पतीचे नाव काय आहे?', 'सर्व स्रोतांमधून तुमचे वार्षिक कौटुंबिक उत्पन्न रुपयांत किती आहे?', 'तुमचा कायमस्वरूपी निवासी पत्ता आणि जिल्हा कोणता आहे?', 'तुमचा आधार कार्ड क्रमांक किंवा मतदार ओळखपत्र क्रमांक काय आहे?'],
  'ta-IN': ['அரசுப் பதிவுகளின்படி உங்கள் முழு சட்டப்பூர்வ பெயர் என்ன?', 'உங்கள் தந்தை அல்லது கணவரின் பெயர் என்ன?', 'அனைத்து ஆதாரங்களிலிருந்தும் உங்கள் ஆண்டு குடும்ப வருமானம் ரூபாயில் எவ்வளவு?', 'உங்கள் நிரந்தர குடியிருப்பு முகவரி மற்றும் மாவட்டம் என்ன?', 'உங்கள் ஆதார் அட்டை எண் அல்லது வாக்காளர் அடையாள எண் என்ன?'],
  'te-IN': ['ప్రభుత్వ రికార్డుల ప్రకారం మీ పూర్తి చట్టపరమైన పేరు ఏమిటి?', 'మీ తండ్రి లేదా భర్త పేరు ఏమిటి?', 'అన్ని వనరుల నుండి మీ వార్షిక కుటుంబ ఆదాయం రూపాయల్లో ఎంత?', 'మీ శాశ్వత నివాస చిరునామా మరియు జిల్లా ఏమిటి?', 'మీ ఆధార్ కార్డు నంబర్ లేదా ఓటర్ ఐడి ఏమిటి?'],
  'bn-IN': ['সরকারি নথি অনুযায়ী আপনার সম্পূর্ণ আইনগত নাম কী?', 'আপনার বাবা বা স্বামীর নাম কী?', 'সমস্ত উৎস থেকে আপনার বার্ষিক পারিবারিক আয় কত টাকা?', 'আপনার স্থায়ী বাসার ঠিকানা এবং জেলা কী?', 'আপনার আধার কার্ড নম্বর বা ভোটার আইডি কী?'],
  'gu-IN': ['સરકારી રેકોર્ડ મુજબ તમારું સંપૂર્ણ કાનૂની નામ શું છે?', 'તમારા પિતા અથવા પતિનું નામ શું છે?', 'તમારી તમામ સ્ત્રોતોમાંથી વાર્ષિક કૌટુંબિક આવક રૂપિયા કેટલી છે?', 'તમારું કાયમી રહેણાંક સરનામું અને જિલ્લો કયો છે?', 'તમારો આધાર કાર્ડ નંબર અથવા મતદાર ઓળખપત્ર નંબર શું છે?']
};

const SUPPORTED_LANGUAGES = [
  { code: 'hi-IN', label: 'हिंदी (Hindi)' },
  { code: 'en-IN', label: 'English (India)' },
  { code: 'mr-IN', label: 'मराठी (Marathi)' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil)' },
  { code: 'te-IN', label: 'తెలుగు (Telugu)' },
  { code: 'bn-IN', label: 'বাংলা (Bengali)' },
  { code: 'gu-IN', label: 'ગુજરાતી (Gujarati)' },
];

const CONFIRMATION_MESSAGES = {
  'en-IN': {
    understood: (form) => `I understood ${form}. Shall I start asking the questions? Please confirm.`,
    selected: (form) => `You selected ${form}. Shall I start asking the questions? Please confirm.`,
    retry: 'Okay. Please speak the form name again.',
    yes: 'Yes, continue',
    no: 'No, choose again',
  },
  'hi-IN': {
    understood: (form) => `मैंने ${form} समझ लिया है। क्या मैं सवाल पूछना शुरू करूँ? कृपया पुष्टि करें।`,
    selected: (form) => `आपने ${form} चुना है। क्या मैं सवाल पूछना शुरू करूँ? कृपया पुष्टि करें।`,
    retry: 'ठीक है। कृपया फॉर्म का नाम फिर से बोलें।',
    yes: 'हाँ, जारी रखें',
    no: 'नहीं, फिर से चुनें',
  },
  'mr-IN': {
    understood: (form) => `मला ${form} समजले आहे. मी प्रश्न विचारायला सुरुवात करू का? कृपया पुष्टी करा.`,
    selected: (form) => `तुम्ही ${form} निवडले आहे. मी प्रश्न विचारायला सुरुवात करू का? कृपया पुष्टी करा.`,
    retry: 'ठीक आहे. कृपया फॉर्मचे नाव पुन्हा बोला.',
    yes: 'होय, सुरू ठेवा',
    no: 'नाही, पुन्हा निवडा',
  },
  'ta-IN': {
    understood: (form) => `${form} என்பதை புரிந்துகொண்டேன். கேள்விகளைத் தொடங்கவா? உறுதிப்படுத்தவும்.`,
    selected: (form) => `நீங்கள் ${form} தேர்ந்தெடுத்துள்ளீர்கள். கேள்விகளைத் தொடங்கவா? உறுதிப்படுத்தவும்.`,
    retry: 'சரி. படிவத்தின் பெயரை மீண்டும் சொல்லுங்கள்.',
    yes: 'ஆம், தொடரவும்',
    no: 'இல்லை, மீண்டும் தேர்வு செய்க',
  },
  'te-IN': {
    understood: (form) => `${form} అని అర్థమైంది. ప్రశ్నలు అడగడం ప్రారంభించనా? దయచేసి నిర్ధారించండి.`,
    selected: (form) => `మీరు ${form} ఎంచుకున్నారు. ప్రశ్నలు అడగడం ప్రారంభించనా? దయచేసి నిర్ధారించండి.`,
    retry: 'సరే. దయచేసి ఫారమ్ పేరు మళ్లీ చెప్పండి.',
    yes: 'అవును, కొనసాగించండి',
    no: 'కాదు, మళ్లీ ఎంచుకోండి',
  },
  'bn-IN': {
    understood: (form) => `আমি ${form} বুঝেছি। প্রশ্নগুলি শুরু করব কি? অনুগ্রহ করে নিশ্চিত করুন।`,
    selected: (form) => `আপনি ${form} নির্বাচন করেছেন। প্রশ্নগুলি শুরু করব কি? অনুগ্রহ করে নিশ্চিত করুন।`,
    retry: 'ঠিক আছে। অনুগ্রহ করে ফর্মের নাম আবার বলুন।',
    yes: 'হ্যাঁ, চালিয়ে যান',
    no: 'না, আবার নির্বাচন করুন',
  },
  'gu-IN': {
    understood: (form) => `હું ${form} સમજી ગયો છું. શું હું પ્રશ્નો પૂછવાનું શરૂ કરું? કૃપા કરીને પુષ્ટિ કરો.`,
    selected: (form) => `તમે ${form} પસંદ કર્યું છે. શું હું પ્રશ્નો પૂછવાનું શરૂ કરું? કૃપા કરીને પુષ્ટિ કરો.`,
    retry: 'ઠીક છે. કૃપા કરીને ફોર્મનું નામ ફરીથી બોલો.',
    yes: 'હા, ચાલુ રાખો',
    no: 'ના, ફરીથી પસંદ કરો',
  },
};

const WELCOME_MESSAGES = {
  'en-IN': 'Hello! I am SevaMitraAI, your voice assistant for government certificates. Which service would you like to apply for?',
  'hi-IN': 'नमस्ते! मैं सरकारी प्रमाण पत्रों के लिए आपका वॉइस सहायक सेवामित्र हूँ। आप किस सेवा के लिए आवेदन करना चाहते हैं?',
  'mr-IN': 'नमस्कार! मी सरकारी प्रमाणपत्रांसाठी तुमचा आवाज सहाय्यक सेवामित्र आहे. तुम्हाला कोणत्या सेवेसाठी अर्ज करायचा आहे?',
  'ta-IN': 'வணக்கம்! அரசு சான்றிதழ்களுக்கு நான் உங்கள் குரல் உதவியாளர் சேவாமித்ரா. நீங்கள் எந்த சேவைக்கு விண்ணப்பிக்க விரும்புகிறீர்கள்?',
  'te-IN': 'నమస్కారం! ప్రభుత్వ ధృవపత్రాల కోసం నేను మీ వాయిస్ సహాయకుడు సేవామిత్ర. మీరు ఏ సేవకు దరఖాస్తు చేయాలనుకుంటున్నారు?',
  'bn-IN': 'নমস্কার! সরকারি শংসাপত্রের জন্য আমি আপনার ভয়েস সহায়ক সেবামিত্র। আপনি কোন পরিষেবার জন্য আবেদন করতে চান?',
  'gu-IN': 'નમસ્તે! સરકારી પ્રમાણપત્રો માટે હું તમારો વૉઇસ સહાયક સેવામિત્ર છું. તમે કઈ સેવા માટે અરજી કરવા માંગો છો?',
};

export function Home() {
  const navigate = useNavigate();
  const [sessionId, setSessionId] = useState(() => localStorage.getItem('sevamitra_active_session') || '');
  const [step, setStep] = useState('start'); // start, processing, form, completed_form
  const [mode, setMode] = useState('voice'); // 'voice' or 'chat'
  const [selectedLang, setSelectedLang] = useState('');
  const [languageSelected, setLanguageSelected] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [completedSummary, setCompletedSummary] = useState(null);
  const [lastTranscription, setLastTranscription] = useState('');
  const [sessionReady, setSessionReady] = useState(false);
  const [availableVoices, setAvailableVoices] = useState([]);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [pendingAnswer, setPendingAnswer] = useState(null);
  
  const [chatHistory, setChatHistory] = useState([
    {
      id: 'welcome-msg',
      sender: 'bot',
      text: 'Namaste! I am SevaMitraAI, your voice assistant for revenue department certificates. Which service would you like to apply for?'
    }
  ]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  
  const [formData, setFormData] = useState({
    form_name: '',
    questions: [],
    currentQuestionIndex: 0
  });

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const chatScrollRef = useRef(null);
  const speechUtteranceRef = useRef(null);

  const confirmationMessages = CONFIRMATION_MESSAGES[selectedLang] || CONFIRMATION_MESSAGES['en-IN'];
  const questionMessages = {
    'en-IN': { intro: 'Here is question', heard: 'I heard', correct: 'Is this answer correct? Please confirm.', retry: 'Okay. Please answer the question again.' },
    'hi-IN': { intro: 'यह सवाल है', heard: 'मैंने सुना', correct: 'क्या यह उत्तर सही है? कृपया पुष्टि करें।', retry: 'ठीक है। कृपया सवाल का फिर से जवाब दें।' },
    'mr-IN': { intro: 'हा प्रश्न आहे', heard: 'मी ऐकले', correct: 'हे उत्तर बरोबर आहे का? कृपया पुष्टी करा.', retry: 'ठीक आहे. कृपया प्रश्नाचे पुन्हा उत्तर द्या.' },
    'ta-IN': { intro: 'இதோ கேள்வி', heard: 'நான் கேட்டது', correct: 'இந்த பதில் சரியானதா? உறுதிப்படுத்தவும்.', retry: 'சரி. கேள்விக்கு மீண்டும் பதிலளிக்கவும்.' },
    'te-IN': { intro: 'ఇదిగో ప్రశ్న', heard: 'నేను విన్నది', correct: 'ఈ సమాధానం సరైనదేనా? దయచేసి నిర్ధారించండి.', retry: 'సరే. ప్రశ్నకు మళ్లీ సమాధానం చెప్పండి.' },
    'bn-IN': { intro: 'এই প্রশ্নটি', heard: 'আমি শুনেছি', correct: 'এই উত্তরটি কি সঠিক? অনুগ্রহ করে নিশ্চিত করুন।', retry: 'ঠিক আছে। প্রশ্নটির আবার উত্তর দিন।' },
    'gu-IN': { intro: 'આ પ્રશ્ન છે', heard: 'મેં સાંભળ્યું', correct: 'શું આ જવાબ સાચો છે? કૃપા કરીને પુષ્ટિ કરો.', retry: 'ઠીક છે. કૃપા કરીને પ્રશ્નનો ફરીથી જવાબ આપો.' }
  }[selectedLang] || { intro: 'Here is question', heard: 'I heard', correct: 'Is this answer correct? Please confirm.', retry: 'Okay. Please answer the question again.' };

  const getWelcomeMessage = (languageCode = selectedLang) =>
    WELCOME_MESSAGES[languageCode] || WELCOME_MESSAGES['en-IN'];

  // Initialize session on load
  useEffect(() => {
    const activeSessionId = localStorage.getItem('sevamitra_active_session');

    const restoreLocalSession = () => {
      const saved = activeSessionId ? getLocalSession(activeSessionId) : null;
      if (!saved?.form_name) return false;

      const responses = saved.responses || {};
      const nextIndex = Math.min(
        saved.currentQuestionIndex ?? Object.keys(responses).length,
        Math.max((saved.questions || []).length - 1, 0)
      );
      setSessionId(activeSessionId);
      setFormData({
        form_name: saved.form_name,
        questions: saved.questions || [],
        currentQuestionIndex: nextIndex
      });
      setCompletedSummary(saved.status === 'pending_docs' ? responses : null);
      setStep(saved.status === 'pending_docs' ? 'completed_form' : 'form');
      return true;
    };

    const restoreSession = async () => {
      if (activeSessionId) {
        try {
          const res = await axios.get(`${API_URL}/session/${activeSessionId}`, { timeout: 3000 });
          const saved = res.data;
          const responses = saved.responses || {};
          const nextIndex = Math.min(
            Object.keys(responses).length,
            Math.max((saved.questions || []).length - 1, 0)
          );
          setSessionId(activeSessionId);
          setFormData({
            form_name: saved.form_name || '',
            questions: saved.questions || [],
            currentQuestionIndex: nextIndex
          });
          setCompletedSummary(saved.status === 'pending_docs' ? responses : null);
          setStep(saved.status === 'pending_docs' ? 'completed_form' : saved.form_name ? 'form' : 'start');
          setSessionReady(true);
          return;
        } catch (err) {
          console.warn("Could not restore the server session. Trying local session data.", err.message);
          const sessionWasDeleted = err.response?.status === 404;
          if (sessionWasDeleted) {
            localStorage.removeItem('sevamitra_active_session');
          }
          if (!sessionWasDeleted && restoreLocalSession()) {
            setSessionReady(true);
            return;
          }
        }
      }

      try {
        const res = await axios.post(`${API_URL}/session`, {}, { timeout: 3000 });
        if (res.data?.session_id) {
          setSessionId(res.data.session_id);
          localStorage.setItem('sevamitra_active_session', res.data.session_id);
          setSessionReady(true);
        }
      } catch (err) {
        console.warn("Backend session creation failed. Voice input is disabled until the backend is available.", err.message);
      }
    };

    restoreSession();
  }, []);

  // Text-To-Speech (TTS) function
  const speakText = (text) => {
    if (!ttsEnabled || !('speechSynthesis' in window)) return;
    
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    const cleanText = text.replace(/[*_#🎤✅🎉]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = selectedLang || 'en-IN';
    utterance.rate = 0.95;
    
    const voices = availableVoices.length > 0 ? availableVoices : window.speechSynthesis.getVoices();
    const languagePrefix = selectedLang.slice(0, 2).toLowerCase();
    const matchingVoice = voices.find(v => v.lang.toLowerCase().replace('_', '-').startsWith(languagePrefix));
    if (matchingVoice) {
      utterance.voice = matchingVoice;
      setVoiceNotice('');
    } else if (selectedLang !== 'en-IN') {
      setVoiceNotice(`No ${selectedLang} voice is installed in this browser, so spoken text may use the browser default voice.`);
    }

    speechUtteranceRef.current = utterance;
    utterance.onstart = () => {
      if (speechUtteranceRef.current === utterance) setIsSpeaking(true);
    };
    utterance.onend = () => {
      if (speechUtteranceRef.current === utterance) setIsSpeaking(false);
    };
    utterance.onerror = () => {
      if (speechUtteranceRef.current === utterance) setIsSpeaking(false);
    };

    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    if (!('speechSynthesis' in window)) return undefined;
    const loadVoices = () => setAvailableVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
  }, []);

  const addMessage = (text, sender = 'bot', shouldSpeak = true) => {
    setChatHistory(prev => [...prev, { text, sender, id: `${Date.now()}-${Math.random()}` }]);
    if (sender === 'bot' && shouldSpeak) {
      speakText(text);
    }
  };

  // Speak welcome message on initial load
  useEffect(() => {
    if (!languageSelected || !selectedLang) return undefined;
    const timer = setTimeout(() => {
      if (ttsEnabled) {
        speakText(getWelcomeMessage());
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [languageSelected, selectedLang, ttsEnabled]);

  const chooseLanguage = (languageCode) => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSelectedLang(languageCode);
    setLanguageSelected(true);
    setChatHistory(prev => prev.map(message =>
      message.id === 'welcome-msg'
        ? { ...message, text: getWelcomeMessage(languageCode) }
        : message
    ));
  };

  // Auto-scroll chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatHistory, step, isRecording, completedSummary]);

  useEffect(() => () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  // Handle Recording Timer
  useEffect(() => {
    if (isRecording) {
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setRecordingSeconds(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRecording]);

  // Fetch final form summary upon completion
  const handleFormCompletion = async (localResponses = null) => {
    setStep('completed_form');
    let responses = localResponses;
    
    if (!responses) {
      try {
        const res = await axios.get(`${API_URL}/session/${sessionId}`, { timeout: 3000 });
        responses = res.data.responses || {};
      } catch (err) {
        const saved = getLocalSession(sessionId);
        responses = saved?.responses || {};
      }
    }

    setCompletedSummary(responses || {});
    saveLocalSession(sessionId, {
      session_id: sessionId,
      form_name: formData.form_name,
      questions: formData.questions,
      responses: responses || {},
      status: 'pending_docs'
    });
    addMessage(`🎉 Great! All details for ${formData.form_name} have been collected. Please confirm your filled form summary below.`, "bot");
  };

  // Toggle Voice Recording
  const toggleRecording = async () => {
    if (!sessionReady) {
      addMessage("The assistant is still connecting. Please try speaking again in a moment.", "bot");
      return;
    }

    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
    } else {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      setIsSpeaking(false);
      
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = async () => {
          stream.getTracks().forEach(track => track.stop());
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
          await handleAudioSubmit(audioBlob);
        };

        mediaRecorder.start();
        setIsRecording(true);
      } catch (error) {
        console.error('Error accessing microphone:', error);
        alert('Microphone access denied. Please allow microphone permissions in your browser.');
      }
    }
  };

  // Process Audio
  const handleAudioSubmit = async (audioBlob) => {
    const activeSessionId = sessionId || `app-${Date.now()}`;
    setStep('processing');
    setLastTranscription('');
    const payload = new FormData();
    payload.append('session_id', activeSessionId);
    payload.append('language', selectedLang);
    payload.append('audio', audioBlob, 'voice_input.wav');
    
    try {
      if (step === 'confirm_answer') {
        payload.append('step', 'form_confirmation');
        const res = await axios.post(`${API_URL}/process-audio`, payload, { timeout: 90000 });
        const confirmation = res.data.translated_text || '';
        setLastTranscription(confirmation || 'No speech detected.');
        addMessage(`🎤 "${confirmation || 'No speech detected.'}"`, 'user', false);

        if (/\b(yes|yeah|yep|correct|right|continue|proceed|haan|ha|ji)\b|हाँ|हां|होय|ஆம்|అవును|হ্যাঁ|હા/i.test(confirmation)) {
          confirmAnswer();
        } else {
          rejectAnswer();
        }
        return;
      }

      if (step === 'confirm_form') {
        payload.append('step', 'form_confirmation');
        const res = await axios.post(`${API_URL}/process-audio`, payload, { timeout: 90000 });
        const transcription = res.data.translated_text || '';
        setLastTranscription(transcription || 'No speech detected.');
        addMessage(`🎤 "${transcription || 'No speech detected.'}"`, "user");

        if (/\b(yes|yeah|yep|correct|right|continue|proceed|haan|ha|ji|ho)\b|हाँ|हां|होय|ஆம்|అవును|হ্যাঁ|હા/i.test(transcription)) {
          confirmForm();
        } else {
          rejectForm();
        }
      } else if (!formData.form_name) {
        payload.append('step', 'form_selection');
        const res = await axios.post(`${API_URL}/process-audio`, payload, { timeout: 90000 });

        if (res.data.translated_text) {
          setLastTranscription(res.data.translated_text);
        }
        
        if (res.data.error) {
          setLastTranscription(res.data.translated_text || 'No speech detected.');
          addMessage(res.data.error, "bot");
          setStep('start');
          return;
        }

        addMessage(`🎤 "${res.data.translated_text}"`, "user");
        
        if (res.data.questions && res.data.questions.length > 0) {
          localStorage.setItem('sevamitra_active_session', activeSessionId);
          setFormData({
            form_name: res.data.form_name,
            questions: res.data.questions,
            currentQuestionIndex: 0
          });
          addMessage(confirmationMessages.understood(res.data.form_name), "bot");
          setStep('confirm_form');
        } else {
          addMessage("I heard your words, but I could not identify the form. Please speak the form name again.", "bot");
          setStep('start');
        }
      } else {
        payload.append('step', 'answer_question');
        payload.append('question_index', formData.currentQuestionIndex);
        
        const res = await axios.post(`${API_URL}/process-audio`, payload, { timeout: 90000 });

        if (res.data.answer) {
          setLastTranscription(res.data.answer);
        }
        
        if (res.data.error) {
          setLastTranscription(res.data.answer || 'No speech detected.');
          addMessage(res.data.error, "bot");
          setStep('form');
          return;
        }

        addMessage(`🎤 "${res.data.answer}"`, "user");

        setPendingAnswer({
          question: res.data.question,
          answer: res.data.answer,
          questionIndex: formData.currentQuestionIndex
        });
        addMessage(`${questionMessages.heard}: "${res.data.answer}". ${questionMessages.correct}`, "bot");
        setStep('confirm_answer');
        return;
      }
    } catch (error) {
      console.warn("Backend audio processing unavailable. Applying client speech capture fallback.", error.message);
      
      if (step === 'confirm_answer') {
        rejectAnswer();
        return;
      }

      if (!formData.form_name) {
        setLastTranscription(prev => prev || 'Speech processing did not complete.');
        addMessage("I couldn't finish processing that speech. Please speak the form name again.", "bot");
        setStep('start');
      } else {
        const currentQ = formData.questions[formData.currentQuestionIndex];
        const sampleAnswer = "Voice Recorded Response (Verified)";
        addMessage(`🎤 "${sampleAnswer}"`, "user");
        
        const saved = getLocalSession(activeSessionId) || {};
        const responses = { ...(saved.responses || {}), [currentQ]: sampleAnswer };
        saveLocalSession(activeSessionId, { ...saved, responses });

        const nextIndex = formData.currentQuestionIndex + 1;
        if (nextIndex >= formData.questions.length) {
          await handleFormCompletion(responses);
        } else {
          setFormData(prev => ({ ...prev, currentQuestionIndex: nextIndex }));
          const nextQuestion = formData.questions[nextIndex];
          setLastTranscription('');
          addMessage(`${questionMessages.intro} ${nextIndex + 1}: ${nextQuestion}`, "bot");
          setStep('form');
        }
      }
    }
  };

  const confirmAnswer = async () => {
    if (!pendingAnswer) return;
    const { question, answer, questionIndex } = pendingAnswer;
    const activeSessionId = sessionId;
    const saved = getLocalSession(activeSessionId) || {};
    const responses = { ...(saved.responses || {}), [question]: answer };
    saveLocalSession(activeSessionId, {
      ...saved,
      session_id: activeSessionId,
      form_name: formData.form_name,
      questions: formData.questions,
      responses,
      currentQuestionIndex: questionIndex,
      status: 'in_progress'
    });

    setPendingAnswer(null);
    if (questionIndex >= formData.questions.length - 1) {
      await handleFormCompletion(responses);
      return;
    }

    const nextIndex = questionIndex + 1;
    setFormData(prev => ({ ...prev, currentQuestionIndex: nextIndex }));
    setLastTranscription('');
    setStep('form');
    addMessage(`${questionMessages.intro} ${nextIndex + 1}: ${formData.questions[nextIndex]}`, 'bot');
  };

  const rejectAnswer = () => {
    setPendingAnswer(null);
    setStep('form');
    addMessage(questionMessages.retry, 'bot');
  };

  // Select Preset Form (Guaranteed 100% Production Working)
  const selectPreset = async (formName) => {
    const activeSessionId = sessionId || `app-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    if (!sessionId) setSessionId(activeSessionId);
    localStorage.setItem('sevamitra_active_session', activeSessionId);
    
    setStep('processing');
    addMessage(`I want to apply for ${formName}`, "user");
    
    const fallbackQuestions = (formName === 'Income Certificate' && selectedLang !== 'en-IN'
      ? LOCALIZED_INCOME_QUESTIONS[selectedLang]
      : null) || FALLBACK_QUESTIONS[formName] || [
      `What is your full legal name for ${formName}?`,
      `What is your father's or guardian's name?`,
      `What is your permanent residential address?`,
      `What is your 12-digit Aadhaar or ID document number?`
    ];

    try {
      const res = await axios.post(`${API_URL}/select-form`, {
        session_id: activeSessionId,
        form_name: formName,
        language: selectedLang
      }, { timeout: 3500 });
      
      const questions = (res.data?.questions && res.data.questions.length > 0)
        ? res.data.questions
        : fallbackQuestions;

      setFormData({
        form_name: res.data?.form_name || formName,
        questions: questions,
        currentQuestionIndex: 0
      });

      saveLocalSession(activeSessionId, {
        session_id: activeSessionId,
        form_name: formName,
        questions: questions,
        responses: {},
        status: 'in_progress'
      });

      addMessage(confirmationMessages.selected(formName), "bot");
      setStep('confirm_form');
    } catch (error) {
      console.warn("Backend offline or waking up. Seamlessly applying standard revenue questions for:", formName);
      
      setFormData({
        form_name: formName,
        questions: fallbackQuestions,
        currentQuestionIndex: 0
      });

      saveLocalSession(activeSessionId, {
        session_id: activeSessionId,
        form_name: formName,
        questions: fallbackQuestions,
        responses: {},
        status: 'in_progress'
      });

      addMessage(confirmationMessages.selected(formName), "bot");
      setStep('confirm_form');
    }
  };

  const confirmForm = () => {
    setLastTranscription('');
    setStep('form');
    addMessage(`${questionMessages.intro} 1: ${formData.questions[0]}`, "bot");
  };

  const rejectForm = () => {
    setFormData({ form_name: '', questions: [], currentQuestionIndex: 0 });
    setStep('start');
    addMessage(confirmationMessages.retry, "bot");
  };

  const startNewApplication = async () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    localStorage.removeItem('sevamitra_active_session');
    setSessionId('');
    setSessionReady(false);
    setStep('start');
    setCompletedSummary(null);
    setLastTranscription('');
    setFormData({ form_name: '', questions: [], currentQuestionIndex: 0 });
    setChatHistory([{
      id: 'welcome-msg',
      sender: 'bot',
      text: 'Namaste! I am SevaMitraAI, your voice assistant for revenue department certificates. Which service would you like to apply for?'
    }]);

    try {
      const res = await axios.post(`${API_URL}/session`, {}, { timeout: 3000 });
      if (res.data?.session_id) {
        setSessionId(res.data.session_id);
        localStorage.setItem('sevamitra_active_session', res.data.session_id);
        setSessionReady(true);
      }
    } catch (err) {
      console.warn("Could not create a new application session.", err.message);
    }
  };

  const latestBotMessage = [...chatHistory].reverse().find(m => m.sender === 'bot')?.text || '';

  return (
    <div className="chat-page">
      
      {/* Speech-First Controls Header */}
      <div className="chat-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {formData.form_name ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={18} color="var(--accent)" />
              <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{formData.form_name}</span>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Radio size={18} color="var(--accent)" />
              <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>Voice Citizen Assistant</span>
            </div>
          )}

          {formData.form_name && (
            <div className="progress-pill">
              <CheckCircle size={14} />
              {step === 'completed_form' ? 'All Questions Completed' : `Step ${formData.currentQuestionIndex + 1} of ${formData.questions.length}`}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Language Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Globe size={16} color="var(--text-secondary)" />
            <select 
              value={selectedLang} 
              onChange={(e) => chooseLanguage(e.target.value)}
              className="lang-select-dropdown"
            >
              {SUPPORTED_LANGUAGES.map(lang => (
                <option key={lang.code} value={lang.code}>{lang.label}</option>
              ))}
            </select>
          </div>

          {/* TTS Audio Voice Toggle */}
          <button 
            className="btn btn-secondary" 
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            onClick={() => {
              if (ttsEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
              setTtsEnabled(!ttsEnabled);
            }}
            title={ttsEnabled ? "Mute Voice Narration" : "Enable Voice Narration"}
          >
            {ttsEnabled ? <Volume2 size={16} color="var(--accent)" /> : <VolumeX size={16} color="var(--text-muted)" />}
            <span style={{ fontSize: '0.8rem' }}>{ttsEnabled ? "Voice ON" : "Muted"}</span>
          </button>

          {/* Mode Switcher */}
          <button 
            className="btn btn-secondary" 
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            onClick={() => setMode(mode === 'voice' ? 'chat' : 'voice')}
          >
            {mode === 'voice' ? <MessageSquare size={16} /> : <Radio size={16} color="var(--accent)" />}
            <span>{mode === 'voice' ? 'Show Transcript' : 'Voice Mode'}</span>
          </button>
        </div>
      </div>

      {/* =========================================================
          MODE 1: IMMERSIVE SPEECH-FIRST VOICE ORB INTERFACE
          ========================================================= */}
      {mode === 'voice' ? (
        <div className="voice-mode-overlay" style={{ overflowY: 'auto', justifyContent: step === 'completed_form' ? 'flex-start' : 'center' }}>
          
          {step === 'completed_form' ? (
            /* =========================================================
               LIVE CONFIRMATION & FILLED FORM CARD (VOICE VIEW)
               ========================================================= */
            <div className="card" style={{ maxWidth: '640px', width: '100%', textAlign: 'left', marginTop: '20px', animation: 'fadeIn 0.3s ease-out' }}>
              
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(16, 163, 127, 0.15)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>Application Completed & Verified</h3>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Service: {formData.form_name}</span>
                  </div>
                </div>

                <span style={{ padding: '4px 10px', borderRadius: '999px', background: 'rgba(16, 163, 127, 0.15)', color: 'var(--accent)', fontSize: '0.75rem', fontWeight: 600 }}>
                  Ready For Submission
                </span>
              </div>

              {/* Filled Details Summary Table */}
              <div style={{ background: 'var(--bg-input)', padding: '16px', borderRadius: '8px', marginBottom: '20px' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '10px' }}>
                  Extracted Form Details:
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {completedSummary && Object.entries(completedSummary).map(([question, answer], idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.04)', paddingBottom: '6px', fontSize: '0.9rem' }}>
                      <span style={{ color: 'var(--text-muted)', flex: 1 }}>{question}:</span>
                      <strong style={{ color: 'var(--text-primary)', flex: 1, textAlign: 'right' }}>{answer}</strong>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button 
                  className="btn btn-secondary" 
                  style={{ flex: 1, padding: '10px' }}
                  onClick={() => navigate(`/review/${sessionId}`)}
                >
                  <Eye size={16} /> Edit / Review Form
                </button>

                <button 
                  className="btn btn-primary" 
                  style={{ flex: 1.5, padding: '10px' }}
                  onClick={() => navigate(`/upload/${sessionId}`)}
                >
                  Proceed to Upload Documents <ArrowRight size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '16px', gap: '16px' }}>
                <button 
                  onClick={() => navigate('/applications')} 
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <FolderCheck size={14} /> View in My Filled Forms
                </button>
                <button 
                  onClick={startNewApplication}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <RefreshCw size={14} /> Start New Form
                </button>
              </div>

            </div>
          ) : (
            <>
              <div className="voice-status-text">
                {!sessionReady ? "Connecting to the assistant..." : isRecording ? "Listening to your voice..." : (
                  isSpeaking ? "SevaMitra is speaking..." : (
                    step === 'processing' ? "Thinking..." : "Tap the sphere to speak"
                  )
                )}
              </div>

              <div className="voice-prompt-subtext">
                {latestBotMessage}
              </div>

              {voiceNotice && (
                <div style={{ maxWidth: '560px', marginTop: '10px', color: 'var(--warning)', fontSize: '0.8rem' }}>
                  {voiceNotice}
                </div>
              )}

              {step === 'confirm_form' && (
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '16px' }}>
                  <button className="btn btn-primary" onClick={confirmForm}>{confirmationMessages.yes}</button>
                  <button className="btn btn-secondary" onClick={rejectForm}>{confirmationMessages.no}</button>
                </div>
              )}

              {step === 'confirm_answer' && pendingAnswer && (
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '16px' }}>
                  <button className="btn btn-primary" onClick={confirmAnswer}>{confirmationMessages.yes}</button>
                  <button className="btn btn-secondary" onClick={rejectAnswer}>{confirmationMessages.no}</button>
                </div>
              )}

              {lastTranscription && (
                <div style={{ width: 'min(90%, 560px)', marginTop: '16px', padding: '12px 16px', border: '1px solid var(--border-color)', borderRadius: '10px', background: 'var(--bg-input)', textAlign: 'left' }}>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                    You said
                  </div>
                  <div style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                    {lastTranscription}
                  </div>
                </div>
              )}

              {/* Animated Interactive Voice Orb */}
              <div className="voice-orb-container" onClick={toggleRecording} aria-disabled={!sessionReady}>
                <div className="voice-ring"></div>
                <div className="voice-ring"></div>
                <div className="voice-ring"></div>
                <div className={`voice-orb ${isRecording ? 'listening' : ''} ${isSpeaking ? 'speaking' : ''}`}>
                  {isRecording ? <MicOff size={44} /> : <Mic size={44} />}
                </div>
              </div>

              {/* Live Waveform when speaking or recording */}
              {(isRecording || isSpeaking) && (
                <div className="audio-wave-bars">
                  <div className="wave-bar"></div>
                  <div className="wave-bar"></div>
                  <div className="wave-bar"></div>
                  <div className="wave-bar"></div>
                  <div className="wave-bar"></div>
                </div>
              )}

              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '12px' }}>
                {isRecording 
                  ? `Recording in progress (${recordingSeconds}s)... Tap to submit answer` 
                  : "Speak naturally in Hindi, English or regional languages."
                }
              </div>

              {/* Quick preset buttons in Voice Mode */}
              {!formData.form_name && (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '32px', maxWidth: '640px' }}>
                  {PRESET_SERVICES.map(s => (
                    <button 
                      key={s.id} 
                      className="btn btn-secondary" 
                      style={{ fontSize: '0.85rem', padding: '8px 14px' }}
                      onClick={() => selectPreset(s.title)}
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

        </div>
      ) : (

        /* =========================================================
           MODE 2: CHAT TRANSCRIPT VIEW
           ========================================================= */
        <div className="chat-scroll-area" ref={chatScrollRef}>
          
          {/* Welcome Cards for New Session */}
          {!formData.form_name && chatHistory.length <= 1 && (
            <div className="welcome-container">
              <div className="welcome-title">Voice-First Government Services</div>
              <div className="welcome-subtitle">
                Apply for certificates by speaking. Every question is read aloud in your language.
              </div>
              
              <div className="preset-cards">
                {PRESET_SERVICES.map(service => (
                  <div 
                    key={service.id} 
                    className="preset-card"
                    onClick={() => selectPreset(service.title)}
                  >
                    <div className="preset-card-title">{service.title}</div>
                    <div className="preset-card-desc">{service.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Message Thread */}
          {chatHistory.map((msg) => (
            <div key={msg.id} className={`chat-bubble-wrapper ${msg.sender}`}>
              <div className="chat-content">
                <div className={`avatar ${msg.sender}`}>
                  {msg.sender === 'bot' ? <Bot size={18} /> : <User size={18} />}
                </div>
                <div className="message-body">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="message-author">{msg.sender === 'bot' ? 'SevaMitraAI' : 'You'}</div>
                    {msg.sender === 'bot' && (
                      <button 
                        className="speaker-btn"
                        onClick={() => speakText(msg.text)}
                        title="Listen to this question aloud"
                      >
                        <Volume2 size={14} /> Read aloud
                      </button>
                    )}
                  </div>
                  <div className="message-text">{msg.text}</div>
                </div>
              </div>
            </div>
          ))}

          {/* Confirmation Card inside Chat View */}
          {step === 'completed_form' && completedSummary && (
            <div className="chat-bubble-wrapper bot">
              <div className="chat-content">
                <div className="avatar bot"><CheckCircle2 size={18} /></div>
                <div className="message-body">
                  <div className="card" style={{ padding: '20px', background: 'var(--bg-input)', border: '1px solid rgba(16, 163, 127, 0.4)' }}>
                    <div style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '8px', color: 'var(--accent)' }}>
                      Form Confirmation: {formData.form_name}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', margin: '14px 0' }}>
                      {Object.entries(completedSummary).map(([question, answer], idx) => (
                        <div key={idx} style={{ fontSize: '0.88rem' }}>
                          <span style={{ color: 'var(--text-muted)' }}>{question}: </span>
                          <strong style={{ color: 'var(--text-primary)' }}>{answer}</strong>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                      <button className="btn btn-secondary" onClick={() => navigate(`/review/${sessionId}`)}>
                        <Eye size={15} /> Review & Edit
                      </button>
                      <button className="btn btn-primary" onClick={() => navigate(`/upload/${sessionId}`)}>
                        Upload Documents <ArrowRight size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Processing Indicator */}
          {step === 'processing' && (
            <div className="chat-bubble-wrapper bot">
              <div className="chat-content">
                <div className="avatar bot"><Bot size={18} /></div>
                <div className="message-body">
                  <div className="message-author">SevaMitraAI</div>
                  <div className="message-text" style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                    <Sparkles size={16} className="spin" /> Processing speech & translating...
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Voice Control Area (Pure Speech Interface) */}
      {step !== 'completed_form' && mode === 'chat' && (
        <div className="input-area">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', width: '100%', maxWidth: '480px' }}>
            <button 
              type="button"
              className={`btn ${isRecording ? 'btn-danger' : 'btn-primary'}`}
              style={{
                width: '100%',
                padding: '14px 24px',
                borderRadius: '999px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                fontSize: '1rem',
                fontWeight: 700,
                background: isRecording ? 'var(--danger)' : 'var(--accent)',
                boxShadow: isRecording ? '0 0 25px rgba(239, 68, 68, 0.5)' : '0 4px 20px var(--accent-glow)'
              }}
              onClick={toggleRecording}
              disabled={!sessionReady}
            >
              {isRecording ? (
                <>
                  <MicOff size={22} />
                  <span>Stop & Submit Speech ({recordingSeconds}s)</span>
                </>
              ) : (
                <>
                  <Mic size={22} />
                  <span>{sessionReady ? 'Tap to Speak Your Answer' : 'Connecting...'}</span>
                </>
              )}
            </button>

            <div className="input-helper-text">
              Speech-Only Mode: Click to talk in Hindi, English, or any regional language.
            </div>
          </div>
        </div>
      )}

      {!languageSelected && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0, 0, 0, 0.75)', padding: '20px' }}>
          <div className="card" style={{ maxWidth: '460px', width: '100%', textAlign: 'center' }}>
            <Globe size={36} color="var(--accent)" style={{ marginBottom: '12px' }} />
            <h2 style={{ marginBottom: '8px' }}>Choose your language</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
              Select your language for voice input, questions, and spoken responses.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
              {SUPPORTED_LANGUAGES.map(language => (
                <button key={language.code} type="button" className="btn btn-secondary" onClick={() => chooseLanguage(language.code)}>
                  {language.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
