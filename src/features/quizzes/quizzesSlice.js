
import { createSlice } from "@reduxjs/toolkit";

const initialState = {

  quizzes: {},
}

const quizzesSlice = createSlice({
  name: "quizzes",
  initialState,
  reducers: {
    addQuiz: (state, action) => {
      const  {id, name, topicId, cardIds, icon} = action.payload;

      state.quizzes[id] = {
        id,
        name,
        topicId,
        cardIds,
        icon,
      };
    },

    deleteQuiz: (state, action) => {
      delete state.quizzes[action.payload];
    },

    updateQuizName: (state, action) => {
      const { quizId, name } = action.payload;
      const quiz = state.quizzes[quizId];
    
      if (quiz) {
        quiz.name = name;
      }
    },

    updateQuizTopic: (state, action) => {
      const { quizId, topicId } = action.payload;
      const quiz = state.quizzes[quizId];
    
      if (quiz) {
        quiz.topicId = topicId;
      }
    },

    updateQuizIcon: (state, action) => {
      const { quizId, icon } = action.payload;
      const quiz = state.quizzes[quizId];
    
      if (quiz) {
        quiz.icon = icon;
      }
    },

    addCardIdsToQuiz: (state, action) => {
      const { quizId, cardIds } = action.payload;
      const quiz = state.quizzes[quizId];

      if (quiz) {
        quiz.cardIds.push(...cardIds);
      }
    },

    setQuizCardIds: (state, action) => {
      const { quizId, cardIds } = action.payload;
      const quiz = state.quizzes[quizId];

      if (quiz) {
        quiz.cardIds = cardIds;
      }
    },
  },
});

export const selectQuizzes = (state) => state.quizzes.quizzes;
export const { addQuiz, addCardIdsToQuiz, setQuizCardIds, deleteQuiz, updateQuizName, updateQuizIcon, updateQuizTopic } = quizzesSlice.actions;
export default quizzesSlice.reducer;

