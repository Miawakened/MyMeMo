import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useOutletContext } from "react-router-dom";
import ROUTES from "../../app/routes";
import { accountApiFetch } from "../../utils/accountApiFetch";
import { ALL_ICONS } from "../../data/icons";
import { requestErrorMessage } from "../../utils/requestErrorMessage";
import {
  selectQuizzes,
  setAccountQuizzes,
  selectAccountQuizzes
} from "./quizzesSlice";
import { selectTopics, selectAccountTopics } from "../topics/topicsSlice";

export default function Quizzes() {

  const { currentUser, authLoading, apiUrl } = useOutletContext();
  const dispatch = useDispatch();
  const [accountLoadError, setAccountLoadError] = useState("");

  useEffect(() => {
    if (authLoading || !currentUser) return;

    let active = true;

    async function loadAccountQuizzes() {
      try {
        const response = await accountApiFetch(`${apiUrl}/api/quizzes`, {
          credentials: "include",
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error?.message || "Could not load your quizzes.");
        }

        if (active) {
          dispatch(setAccountQuizzes(data.quizzes));
          setAccountLoadError("");
        }
      } catch (error) {
        if (active) {
          setAccountLoadError(
            requestErrorMessage(error, "Could not load your quizzes.")
          );
        }
      }
    }

    loadAccountQuizzes();

    return () => {
      active = false;
    };
  }, [apiUrl, authLoading, currentUser, dispatch]);

const guestQuizzes = useSelector(selectQuizzes);
const accountQuizzes = useSelector(selectAccountQuizzes);
const guestTopics = useSelector(selectTopics);
const accountTopics = useSelector(selectAccountTopics);

const quizzes = currentUser ? accountQuizzes : guestQuizzes;
const topics = currentUser ? accountTopics : guestTopics;
  const [searchTerm, setSearchTerm] = useState("");

  if (authLoading) {
    return (
      <section className="center">
        <p role="status">Checking your sign-in status...</p>
      </section>
    );
  }

const filteredQuizzes = Object.values(quizzes).filter((quiz) =>
  quiz.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
);
  return (
    <section className="center topics-page">
            {accountLoadError && <p role="alert">{accountLoadError}</p>}
      <div className="topics-heading-row">
    <div>
        <h1>Quizzes</h1>
        <p className="topics-subtitle">All your quizzes in one place.</p>
      </div>

      <div className="topic-search">
        <input
          className="topic-search-input"
          type="search"
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.currentTarget.value)}
          placeholder="Search quizzes..."
          aria-label="Search quizzes"
        />
        {!searchTerm && (
          <span className="topic-search-icon" aria-hidden="true">⌕</span>
        )}
      </div>
    </div>
      <ul className="all-quizzes-list">
        {filteredQuizzes.map((quiz) => {
          const image = quiz.image_key
          ? `${apiUrl}/api/quizzes/${quiz.id}/image?v=${encodeURIComponent(quiz.image_key)}`
          : quiz.icon || ALL_ICONS[0].url;

          return (
            <li className="topic-quiz-card" key={quiz.id}>
            <Link to={ROUTES.quizRoute(quiz.id)} className="topic-quiz-link">
              <div className="topic-quiz-cover">
              <img
                crossOrigin={quiz.image_key ? "use-credentials" : undefined}
                src={image}
                alt=""
                className={
                  quiz.image_key || image.startsWith("data:image/")
                    ? "topic-quiz-image-custom"
                    : "topic-quiz-image-default"
                }
              />
              </div>

              <div className="topic-quiz-info">
                <h2>{quiz.name}</h2>
                <p>
                  {topics[quiz.topicId]?.name || "No topic"}
                  {" · "}
                  {currentUser
                  ? Number(quiz.card_count || 0)
                  : (quiz.cardIds || []).length}{" "}
                {(currentUser
                  ? Number(quiz.card_count || 0)
                  : (quiz.cardIds || []).length) === 1
                  ? "card"
                  : "cards"}
                </p>
              </div>
            </Link>

            <Link
              to={ROUTES.addCardsRoute(quiz.id)}
              className="quiz-settings-arrow"
              title="Open quiz settings"
              aria-label={`Open settings for ${quiz.name}`}
            >
              ›
            </Link>
          </li>
          );
        })}
      </ul>
    </section>
  );
}
