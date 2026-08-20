import streamlit as st
import whisper
import json
import os
import tempfile
import sounddevice as sd
from scipy.io.wavfile import write

# -----------------------------
# Load Whisper model
# -----------------------------
@st.cache_resource
def load_model():
    return whisper.load_model("base")

model = load_model()

# -----------------------------
# Questions
# -----------------------------
questions = [
    "What is your name?",
    "Where do you live?",
    "What is your current job?",
    "What are your technical skills?",
    "Tell me about your experience."
]

# -----------------------------
# Session state
# -----------------------------
if "question_index" not in st.session_state:
    st.session_state.question_index = 0

if "responses" not in st.session_state:
    st.session_state.responses = []


# -----------------------------
# Save JSON
# -----------------------------
def save_to_json():
    with open("responses.json", "w", encoding="utf-8") as f:
        json.dump(
            st.session_state.responses,
            f,
            indent=4,
            ensure_ascii=False
        )


# -----------------------------
# Record audio
# -----------------------------
def record_audio(duration=10, sample_rate=16000):

    st.info(f"Recording for {duration} seconds... Speak now!")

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

    write(temp_file.name, sample_rate, audio)

    return temp_file.name


# -----------------------------
# UI
# -----------------------------
st.title("🎤 Voice Form")

current_question = questions[st.session_state.question_index]

st.subheader(
    f"Question {st.session_state.question_index + 1} "
    f"of {len(questions)}"
)

st.write(current_question)


# -----------------------------
# Record button
# -----------------------------
if st.button("🎤 Record Answer"):

    audio_file = record_audio()

    st.info("Transcribing...")

    result = model.transcribe(
        audio_file,
        task="translate")

    answer = result["text"].strip()

    st.success("Answer detected!")

    st.write("### Your Answer")
    st.write(answer)

    # Store response
    response = {
        "question": current_question,
        "answer": answer
    }

    st.session_state.responses.append(response)

    # Save immediately
    save_to_json()

    # Delete temporary audio
    os.remove(audio_file)

    st.success("Answer saved to responses.json")


# -----------------------------
# Next question
# -----------------------------
if st.session_state.question_index < len(questions) - 1:

    if st.button("➡️ Next Question"):
        st.session_state.question_index += 1
        st.rerun()

else:

    st.success("🎉 All questions completed!")

    st.write("### Collected Responses")

    st.json(st.session_state.responses)