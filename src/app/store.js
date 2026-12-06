import { configureStore } from "@reduxjs/toolkit";
import {
  FLUSH,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  REHYDRATE,
  persistReducer,
  persistStore,
  createTransform
} from "redux-persist";
import localForage from "localforage";
import { combineReducers } from "redux";
import topicsReducer from "../features/topics/topicsSlice";
import quizzesReducer from "../features/quizzes/quizzesSlice";
import cardsReducer from "../features/cards/cardsSlice";

const clearAccountCachesForPersistence = createTransform(
  (state, key) => {
    if (!state) return state;

    if (key === "topics") {
      return { ...state, accountTopics: {} };
    }

    if (key === "quizzes") {
      return { ...state, accountQuizzes: {} };
    }

    return state;
  },
  (state, key) => {
    if (!state) return state;

    if (key === "topics") {
      return { ...state, accountTopics: {} };
    }

    if (key === "quizzes") {
      return { ...state, accountQuizzes: {} };
    }

    return state;
  },
  { whitelist: ["topics", "quizzes"] }
);

const persistConfig = {
  key: "root",
  storage: localForage,
  whitelist: ["topics", "quizzes", "cards"],
  transforms: [clearAccountCachesForPersistence],
};


const rootReducer = combineReducers({
  topics: topicsReducer,
  quizzes: quizzesReducer,
  cards: cardsReducer,
});

const persistedReducer = persistReducer(persistConfig, rootReducer);

const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export const persistor = persistStore(store);
export default store;