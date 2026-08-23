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

    st.info(
        f"🎙️ Recording for {duration} seconds..."
    )

    st.write(
        "Please speak your answer now."
    )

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
# STREAMLIT UI
# ============================================================

st.title("🎤 SevaMitraAI")

#st.write(
#    "Fill government forms using your voice."
#)



# ============================================================
# STEP 1 — FORM SELECTION
# ============================================================

if not st.session_state.form_generated:

    if st.button("Start Assistance"):
        text1 = (
            "Welcome to SevaMitraAI, "
            "What type of revenue form do you want to fill, Please speak."
            )
        text_speech(text1, "en")  

        time.sleep(4)

        with st.spinner("🎤 Listening..."):
            audio_file = record_audio(
                duration=5
            )
        answer = speech_to_english(
            audio_file
        )
        
        text_speech(f"Your answer:{answer}", "en")
        

    
    # form_name = st.text_input(
    #     "What form do you want to fill?",
    #     placeholder="Example: Income Certificate"
    # )



    if st.button(
        "🤖 Generate Questions"
    ):

        if not form_name.strip():

            st.warning(
                "Please enter a form name."
            )

        else:

            with st.spinner(
                "Llama 3.2 is generating the required questions..."
            ):

                try:

                    questions = generate_questions(
                        form_name
                    )

                    if not isinstance(
                        questions,
                        list
                    ):

                        raise ValueError(
                            "LLM did not return a list."
                        )

                    st.session_state.questions = questions

                    st.session_state.form_generated = True

                    st.session_state.question_index = 0

                    st.session_state.responses = []

                    st.session_state.current_answer = None

                    st.rerun()

                except Exception as e:

                    st.error(
                        "Could not generate questions."
                    )

                    st.exception(e)


# ============================================================
# STEP 2 — ASK QUESTIONS
# ============================================================

else:

    questions = st.session_state.questions

    index = st.session_state.question_index


    # ========================================================
    # ALL QUESTIONS COMPLETED
    # ========================================================

    if index >= len(questions):

        st.success(
            "🎉 All information has been collected!"
        )

        st.header(
            "📋 Collected Information"
        )

        st.json(
            st.session_state.responses
        )

        # ----------------------------------------------------
        # Download JSON
        # ----------------------------------------------------

        json_data = json.dumps(
            st.session_state.responses,
            indent=4,
            ensure_ascii=False
        )

        st.download_button(
            label="⬇️ Download responses.json",

            data=json_data,

            file_name="responses.json",

            mime="application/json"
        )

        # ----------------------------------------------------
        # Start New Form
        # ----------------------------------------------------

        if st.button(
            "🔄 Start New Form"
        ):

            st.session_state.questions = []

            st.session_state.question_index = 0

            st.session_state.responses = []

            st.session_state.form_generated = False

            st.session_state.current_answer = None

            st.rerun()


    # ========================================================
    # CURRENT QUESTION
    # ========================================================

    else:

        question = questions[index]

        st.progress(
            (index + 1) / len(questions)
        )

        st.subheader(
            f"Question {index + 1} of {len(questions)}"
        )

        st.info(
            question
        )


        # ====================================================
        # RECORD ANSWER
        # ====================================================

        if st.button(
            "🎙️ Record Answer"
        ):

            audio_file = None

            try:

                audio_file = record_audio(
                    duration=10
                )

                with st.spinner(
                    "🧠 Whisper is converting your speech to English..."
                ):

                    answer = speech_to_english(
                        audio_file
                    )

                if answer:

                    st.session_state.current_answer = answer

                    st.success(
                        "Answer detected!"
                    )

                    st.write(
                        "### Your Answer"
                    )

                    st.write(
                        answer
                    )

                else:

                    st.warning(
                        "I could not understand the answer. "
                        "Please try again."
                    )

            except Exception as e:

                st.error(
                    "Error while processing your voice."
                )

                st.exception(e)

            finally:

                if (
                    audio_file
                    and os.path.exists(audio_file)
                ):

                    os.remove(audio_file)


        # ====================================================
        # SHOW CURRENT ANSWER
        # ====================================================

        if st.session_state.current_answer:

            st.write(
                "### Detected Answer"
            )

            st.write(
                st.session_state.current_answer
            )


            # =================================================
            # SAVE AND NEXT
            # =================================================

            if st.button(
                "✅ Save & Next"
            ):

                response = {

                    "question": question,

                    "answer":
                        st.session_state.current_answer
                }

                st.session_state.responses.append(
                    response
                )

                save_to_json()

                st.session_state.current_answer = None

                st.session_state.question_index += 1

                st.rerun()