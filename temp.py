import streamlit as st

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
