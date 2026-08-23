import time
import streamlit as st
import app as a

# ============================================================
# STREAMLIT UI
# ============================================================

st.title("🎤 SevaMitraAI")


# ============================================================
# STEP 1 — FORM SELECTION
# ============================================================

if not st.session_state.form_generated:

    if st.button("Start Assistance", key="start_assistance_btn"):

        # ----------------------------------------------------
        # STEP 1: SPEAK QUESTION
        # ----------------------------------------------------

        text1 = (
            "Welcome to SevaMitraAI. "
            "What type of revenue form do you want to fill? "
            "Please speak."
        )

        a.text_speech(text1, "en")

        # ----------------------------------------------------
        # STEP 2: WAIT FOR AUDIO TO START/FINISH
        # ----------------------------------------------------

        time.sleep(4)

        # ----------------------------------------------------
        # STEP 3: RECORD USER'S ANSWER
        # ----------------------------------------------------

        with st.spinner("🎤 Listening..."):

            audio_file = a.record_audio(
                duration=5
            )

        # ----------------------------------------------------
        # STEP 4: CONVERT SPEECH → ENGLISH
        # ----------------------------------------------------

        answer = a.speech_to_english(
            audio_file
        )

        # ----------------------------------------------------
        # STEP 5: SPEAK USER'S ANSWER
        # ----------------------------------------------------

        a.text_speech(
            f"Your answer is: {answer}",
            "en"
        )