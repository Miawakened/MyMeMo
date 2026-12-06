
import { createSlice } from '@reduxjs/toolkit';

const initialState = {

  topics: {},
  accountTopics: {},

};

const topicsSlice = createSlice({

  name: 'topics',
  initialState,
  reducers: {

    addTopic: (state, action) => {
      const {id, name, icon} = action.payload;

      state.topics[id] = {
        id,
        name,
        icon,
        quizIds: [],
      };
    },

    setAccountTopics: (state, action) => {
      state.accountTopics = Object.fromEntries(
        action.payload.map((topic) => [
          topic.id,
          { ...topic, quizIds: [] },
        ])
      );
    },

    updateTopicIcon: (state, action) => {
      const { topicId, icon } = action.payload;
    
      if (state.topics[topicId]) {
        state.topics[topicId].icon = icon;
      }
    },

    updateTopicName: (state, action) => {
      const { topicId, name } = action.payload;
    
      if (state.topics[topicId]) {
        state.topics[topicId].name = name;
      }
    },

    deleteTopic: (state, action) => {
      delete state.topics[action.payload];
    },

    addQuizId: (state, action) => {

      const {id, topicId} = action.payload;
      state.topics[topicId].quizIds.push(id);
    },

    removeQuizId: (state, action) => {
      const { quizId, topicId } = action.payload;
      const topic = state.topics[topicId];
    
      if (topic) {
        topic.quizIds = topic.quizIds.filter((id) => id !== quizId);
      }
    },
    clearGuestTopics: (state) => {
      state.topics = {};
    },

    clearAccountTopics: (state) => {
      state.accountTopics = {};
    },
  },
});

export const {
  addTopic,
  addQuizId,
  setAccountTopics,
  updateTopicIcon,
  deleteTopic,
  removeQuizId,
  updateTopicName,
  clearGuestTopics,
  clearAccountTopics
} = topicsSlice.actions;export default topicsSlice.reducer; 
export const selectTopics = (state) => state.topics.topics;
export const selectAccountTopics = (state) =>
  state.topics.accountTopics || {};