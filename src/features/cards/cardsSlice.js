
import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  cards: {},

};

const cardsSlice = createSlice({
  name: "cards",
  initialState,
  reducers: {
    addCard: (state, action) => {
      const { id, front, back } = action.payload;
  
      state.cards[id] = {
        id,
        front,
        back,
      };
    },
    updateCard: (state, action) => {
      const { id, front, back } = action.payload;
      const card = state.cards[id];

      if (card) {
        card.front = front;
        card.back = back;
      }
    },

    deleteCard: (state, action) => {
      delete state.cards[action.payload];
    },

    clearGuestCards: (state) => {
      state.cards = {};
    },
  },
});

export const selectCardById = (state, cardId) => state.cards.cards[cardId];
export const selectCards = (state) => state.cards.cards;
export const { addCard, updateCard, deleteCard, clearGuestCards } = cardsSlice.actions;
export default cardsSlice.reducer;