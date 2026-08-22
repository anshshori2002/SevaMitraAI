from io import BytesIO
from gtts import gTTS
import streamlit as st

st.title("Text-to-speech App")

text_input = st.text_area("Enter text to convert to speech:")

if st.button("Generate Audio"):
    if text_input.strip():
        # Convert text to speech
        tts = gTTS(text=text_input, lang="en")

        
        # Save audio to an in-memory byte buffer
        audio_buffer = BytesIO()
        tts.write_to_fp(audio_buffer)
        audio_buffer.seek(0)

        st.audio(audio_buffer, format="audio/mp3")
    else:
        st.warning("Please enter some text first")