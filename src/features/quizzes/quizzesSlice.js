
import { createSlice } from "@reduxjs/toolkit";

const initialState = {

  quizzes: {},
  accountQuizzes: {},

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

    setAccountQuizzes: (state, action) => {
      state.accountQuizzes = Object.fromEntries(
        action.payload.map((quiz) => [
          quiz.id,
          {
            ...quiz,
            topicId: quiz.topic_id,
            cardIds: [],
          },
        ])
      );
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
    clearGuestQuizzes: (state) => {
      state.quizzes = {};
    },
    clearAccountQuizzes: (state) => {
      state.accountQuizzes = {};
    },
  },
});

export const selectQuizzes = (state) => state.quizzes.quizzes;
export const {
  addQuiz,
  addCardIdsToQuiz,
  setQuizCardIds,
  setAccountQuizzes,
  deleteQuiz,
  updateQuizName,
  updateQuizIcon,
  updateQuizTopic,
  clearGuestQuizzes,
  clearAccountQuizzes
} = quizzesSlice.actions;
export default quizzesSlice.reducer;
export const selectAccountQuizzes = (state) =>
  state.quizzes.accountQuizzes || {};

