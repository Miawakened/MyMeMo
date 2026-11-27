
import { createSlice } from '@reduxjs/toolkit';

const initialState = {

  topics: {},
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

  },
});

export const { addTopic, addQuizId, updateTopicIcon, deleteTopic, removeQuizId, updateTopicName } = topicsSlice.actions;
export default topicsSlice.reducer; 
export const selectTopics = (state) => state.topics.topics;