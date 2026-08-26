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
        "What is your permanent residential address and district?",
        "What is your Aadhaar Card number or Voter ID?"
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

LOCALIZED_QUESTIONS = {
    "hi-IN": {
        "income certificate": [
            "सरकारी रिकॉर्ड के अनुसार आपका पूरा कानूनी नाम क्या है?",
            "आपके पिता या पति का नाम क्या है?",
            "सभी स्रोतों से आपकी वार्षिक पारिवारिक आय रुपये में कितनी है?",
            "आपका स्थायी आवासीय पता और जिला क्या है?",
            "आपका आधार कार्ड नंबर या वोटर आईडी क्या है?"
        ],
    },
    "mr-IN": {
        "income certificate": [
            "शासकीय नोंदीनुसार तुमचे संपूर्ण कायदेशीर नाव काय आहे?",
            "तुमच्या वडिलांचे किंवा पतीचे नाव काय आहे?",
            "सर्व स्रोतांमधून तुमचे वार्षिक कौटुंबिक उत्पन्न रुपयांत किती आहे?",
            "तुमचा कायमस्वरूपी निवासी पत्ता आणि जिल्हा कोणता आहे?",
            "तुमचा आधार कार्ड क्रमांक किंवा मतदार ओळखपत्र क्रमांक काय आहे?"
        ],
    },
    "ta-IN": {
        "income certificate": [
            "அரசுப் பதிவுகளின்படி உங்கள் முழு சட்டப்பூர்வ பெயர் என்ன?",
            "உங்கள் தந்தை அல்லது கணவரின் பெயர் என்ன?",
            "அனைத்து ஆதாரங்களிலிருந்தும் உங்கள் ஆண்டு குடும்ப வருமானம் ரூபாயில் எவ்வளவு?",
            "உங்கள் நிரந்தர குடியிருப்பு முகவரி மற்றும் மாவட்டம் என்ன?",
            "உங்கள் ஆதார் அட்டை எண் அல்லது வாக்காளர் அடையாள எண் என்ன?"
        ],
    },
    "te-IN": {
        "income certificate": [
            "ప్రభుత్వ రికార్డుల ప్రకారం మీ పూర్తి చట్టపరమైన పేరు ఏమిటి?",
            "మీ తండ్రి లేదా భర్త పేరు ఏమిటి?",
            "అన్ని వనరుల నుండి మీ వార్షిక కుటుంబ ఆదాయం రూపాయల్లో ఎంత?",
            "మీ శాశ్వత నివాస చిరునామా మరియు జిల్లా ఏమిటి?",
            "మీ ఆధార్ కార్డు నంబర్ లేదా ఓటర్ ఐడి ఏమిటి?"
        ],
    },
    "bn-IN": {
        "income certificate": [
            "সরকারি নথি অনুযায়ী আপনার সম্পূর্ণ আইনগত নাম কী?",
            "আপনার বাবা বা স্বামীর নাম কী?",
            "সমস্ত উৎস থেকে আপনার বার্ষিক পারিবারিক আয় কত টাকা?",
            "আপনার স্থায়ী বাসার ঠিকানা এবং জেলা কী?",
            "আপনার আধার কার্ড নম্বর বা ভোটার আইডি কী?"
        ],
    },
    "gu-IN": {
        "income certificate": [
            "સરકારી રેકોર્ડ મુજબ તમારું સંપૂર્ણ કાનૂની નામ શું છે?",
            "તમારા પિતા અથવા પતિનું નામ શું છે?",
            "તમારી તમામ સ્ત્રોતોમાંથી વાર્ષિક કૌટુંબિક આવક રૂપિયા કેટલી છે?",
            "તમારું કાયમી રહેણાંક સરનામું અને જિલ્લો કયો છે?",
            "તમારો આધાર કાર્ડ નંબર અથવા મતદાર ઓળખપત્ર નંબર શું છે?"
        ],
    },
}

def find_supported_form(text: str):
    normalized_text = " ".join(text.lower().split())
    for form_name in SUPPORTED_FORMS:
        if form_name in normalized_text:
            return form_name.title()
    return None

def fallback_questions(form_name: str, language: str = None) -> list:
    form_key = form_name.lower()
    localized = LOCALIZED_QUESTIONS.get(language, {}).get(form_key)
    return localized or SUPPORTED_FORMS.get(form_key, [])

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

BCP47_TO_WHISPER = {
    'en-IN': 'en', 'hi-IN': 'hi', 'mr-IN': 'mr', 'ta-IN': 'ta',
    'te-IN': 'te', 'bn-IN': 'bn', 'gu-IN': 'gu'
}

def generate_questions(form_name: str, language: str = None) -> list:
    language_names = {
        'en-IN': 'English', 'hi-IN': 'Hindi', 'mr-IN': 'Marathi',
        'ta-IN': 'Tamil', 'te-IN': 'Telugu', 'bn-IN': 'Bengali', 'gu-IN': 'Gujarati'
    }
    requested_language = language_names.get(language, 'English')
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
12. Write every question in {requested_language}.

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

def speech_to_english(audio_file_path: str, language: str = None) -> str:
    model = get_whisper_model()
    whisper_language = BCP47_TO_WHISPER.get(language) if language else None
    result = model.transcribe(
        audio_file_path,
        task="transcribe",
        language=whisper_language,
        fp16=False
    )
    return result["text"].strip()
