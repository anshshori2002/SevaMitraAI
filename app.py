import streamlit as st
import whisper
import json
import os
import tempfile
import sounddevice as sd
from scipy.io.wavfile import write
import requests
from gtts import gTTS
from io import BytesIO
import base64
import streamlit.components.v1 as components
import time

# ============================================================
# CONFIGURATION
# ============================================================

OLLAMA_URL = "http://localhost:11434/api/generate"

LLAMA_MODEL = "llama3.2"

WHISPER_MODEL = "base"


# ============================================================
# LOAD WHISPER
# ============================================================

@st.cache_resource
def load_whisper():

    #st.write("Loading Whisper model...")

    model = whisper.load_model(WHISPER_MODEL)

    return model


whisper_model = load_whisper()


# ============================================================
# SESSION STATE
# ============================================================

if "questions" not in st.session_state:
    st.session_state.questions = []

if "question_index" not in st.session_state:
    st.session_state.question_index = 0

if "responses" not in st.session_state:
    st.session_state.responses = []

if "form_generated" not in st.session_state:
    st.session_state.form_generated = False

if "current_answer" not in st.session_state:
    st.session_state.current_answer = None


# ============================================================
# ASK LOCAL LLAMA 3.2
# ============================================================

def ask_llama(prompt):

    payload = {
        "model": LLAMA_MODEL,
        "prompt": prompt,
        "stream": False
    }

    response = requests.post(
        OLLAMA_URL,
        json=payload,
        timeout=120
    )

    response.raise_for_status()

    result = response.json()

    return result["response"]


# ============================================================
# GENERATE QUESTIONS
# ============================================================

def generate_questions(form_name):

    prompt = f"""
You are an intelligent assistant that helps people fill
government forms in India.

The user wants to fill this form:

FORM NAME:
{form_name}

Your task is to determine what information should be collected
from the user in order to fill this form.

Generate the questions that should be asked to the user.

IMPORTANT RULES:

1. Ask only information relevant to this form.
2. Do not ask unnecessary questions.
3. Avoid duplicate questions.
4. Questions must be simple and easy for an ordinary person
   to understand.
5. Ask one piece of information per question whenever possible.
6. Include important personal, address, family, financial,
   employment or other information only if relevant to the form.
7. Do not provide explanations.
8. Do not provide answers.
9. Do not provide markdown.
10. Return ONLY a valid JSON array.
11. Every item in the array must be a string.

Example:

[
    "What is your full name?",
    "What is your father's name?",
    "What is your date of birth?",
    "What is your current residential address?"
]

Now generate the questions for:

{form_name}
"""

    response = ask_llama(prompt)

    # --------------------------------------------------------
    # Clean LLM response
    # --------------------------------------------------------
    
    response = response.strip()

    # Remove markdown code fences if Llama adds them
    if response.startswith("```json"):
        response = response[7:]

    elif response.startswith("```"):
        response = response[3:]

    if response.endswith("```"):
        response = response[:-3]

    response = response.strip()

    # --------------------------------------------------------
    # Convert to Python list
    # --------------------------------------------------------

    questions = json.loads(response)

    return questions


# ============================================================
# RECORD AUDIO
# ============================================================

def record_audio(
    duration=10,
    sample_rate=16000
):

    #st.info(
    #    f"🎙️ Recording for {duration} seconds..."
    #)

    #st.write(
    #    "Please speak your answer now."
    #)

    audio = sd.rec(
        int(duration * sample_rate),
        samplerate=sample_rate,
        channels=1,
        dtype="int16"
    )

    sd.wait()

    temp_file = tempfile.NamedTemporaryFile(
        delete=False,
        suffix=".wav"
    )

    write(
        temp_file.name,
        sample_rate,
        audio
    )

    return temp_file.name


# ============================================================
# WHISPER → ENGLISH
# ============================================================

def speech_to_english(audio_file):

    result = whisper_model.transcribe(
        audio_file,

        # Important:
        # Non-English speech → English
        task="translate",

        # Let Whisper detect the spoken language
        language=None,

        fp16=False
    )

    return result["text"].strip()


# ============================================================
# SAVE JSON
# ============================================================

def save_to_json():

    with open(
        "responses.json",
        "w",
        encoding="utf-8"
    ) as file:

        json.dump(
            st.session_state.responses,
            file,
            indent=4,
            ensure_ascii=False
        )


def text_speech(text, lang):
    tts = gTTS(
        text=text,
        lang=lang
    )
    audio_buffer = BytesIO()
    tts.write_to_fp(audio_buffer)
    audio_buffer.seek(0)
    audio_base64 = base64.b64encode(
            audio_buffer.read()
        ).decode("utf-8")

    # Hidden audio player
    audio_html = f"""
    <audio autoplay>
        <source
            src="data:audio/mp3;base64,{audio_base64}"
            type="audio/mp3"
        >
    </audio>
    """
    components.html(
            audio_html,
            height=0
        )



# ============================================================
# SESSION STATE
# ============================================================

if "step" not in st.session_state:
    st.session_state.step = "start"

if "answer" not in st.session_state:
    st.session_state.answer = ""

if "confirm" not in st.session_state:
    st.session_state.confirm = ""

if "form_name" not in st.session_state:
    st.session_state.form_name = ""

if "questions" not in st.session_state:
    st.session_state.questions = None


# ============================================================
# STREAMLIT UI
# ============================================================

# st.title("🎤 SevaMitraAI")

# if not st.session_state.form_generated:

#     if st.button("Start Assistance"):
#         text1 = (
#             "Welcome to SevaMitraAI, "
#             "What type of revenue form do you want to fill, Please speak."
#             )
#         text_speech(text1, "en")  

#         time.sleep(8)

#         with st.spinner("🎤 Listening..."):
#             audio_file = record_audio(
#                 duration=5
#             )
#         answer = speech_to_english(
#             audio_file
#         )
#         st.write(answer)
#         #text_speech(f"Your answer:{answer}", "en")

#         text_speech(f"You have selected: {answer}. Please confirm by saying Yes or No", "en")
#         new_audio = record_audio(duration=5)
#         confirm = speech_to_english(new_audio)
#         st.write(confirm)
#         if confirm == "Yes":
#             form_name = answer

#             if not form_name.strip():
#                 st.warning(
#                     "Please enter a form name"
#                 )

#             else:

#                 with st.spinner(
#                     "Generating Relevant Questions regarding the form"
#                 ):
#                     questions = generate_questions(form_name)
#                     st.write(questions)

# ============================================================
# UI
# ============================================================

st.title("🎤 SevaMitraAI")


# ============================================================
# STEP 1 — START
# ============================================================

if st.session_state.step == "start":

    if st.button(
        "🎤 Start Assistance",
        key="start_assistance"
    ):

        text1 = (
            "Welcome to SevaMitraAI. "
            "What type of revenue form do you want to fill? "
            "Please speak."
        )

        text_speech(text1, "en")

        # Temporary solution
        time.sleep(8)

        st.session_state.step = "listen_form"

        st.rerun()


# ============================================================
# STEP 2 — LISTEN TO FORM NAME
# ============================================================

elif st.session_state.step == "listen_form":

    with st.spinner("🎤 Listening..."):

        audio_file = record_audio(
            duration=5
        )

    answer = speech_to_english(audio_file)

    st.session_state.answer = answer

    st.write(
        f"### You said: {answer}"
    )

    st.session_state.step = "confirm_form"

    st.rerun()


# ============================================================
# STEP 3 — CONFIRM FORM
# ============================================================

elif st.session_state.step == "confirm_form":

    answer = st.session_state.answer

    text_speech(
        f"You have selected {answer}. "
        "Please confirm by saying Yes or No.",
        "en"
    )

    time.sleep(4)

    with st.spinner("🎤 Listening for confirmation..."):

        new_audio = record_audio(
            duration=5
        )

    confirm = speech_to_english(new_audio)

    st.session_state.confirm = confirm

    st.write(
        f"### Confirmation: {confirm}"
    )

    # Normalize Whisper output
    confirm_clean = confirm.strip().lower()

    if "yes" in confirm_clean:

        st.session_state.form_name = answer

        st.session_state.step = "generate_questions"

        st.rerun()

    elif "no" in confirm_clean:

        st.session_state.step = "listen_form"

        st.rerun()

    else:

        st.warning(
            "I couldn't understand your confirmation. "
            "Please say Yes or No."
        )


# ============================================================
# STEP 4 — GENERATE QUESTIONS
# ============================================================

elif st.session_state.step == "generate_questions":

    form_name = st.session_state.form_name

    if not form_name.strip():

        st.warning(
            "Please provide a form name."
        )

        st.session_state.step = "listen_form"

        st.rerun()

    else:

        with st.spinner(
            "Generating relevant questions regarding the form..."
        ):

            questions = generate_questions(
                form_name
            )

        st.session_state.questions = questions

        st.write("### Questions")

        st.write(questions)

        st.session_state.form_generated = True

        