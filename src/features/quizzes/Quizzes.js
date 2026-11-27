import React, { useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import ROUTES from "../../app/routes";
import { ALL_ICONS } from "../../data/icons";
import { selectQuizzes } from "./quizzesSlice";
import { selectTopics } from "../topics/topicsSlice";

export default function Quizzes() {
  const quizzes = useSelector(selectQuizzes);
  const topics = useSelector(selectTopics);
  const [searchTerm, setSearchTerm] = useState("");

const filteredQuizzes = Object.values(quizzes).filter((quiz) =>
  quiz.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
);
  return (
    <section className="center">
      <div className="topics-heading-row">
    <div>
        <h1>My Quizzes</h1>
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
          const image = quiz.icon || ALL_ICONS[0].url;

          return (
            <li className="topic-quiz-card" key={quiz.id}>
            <Link to={ROUTES.quizRoute(quiz.id)} className="topic-quiz-link">
              <div className="topic-quiz-cover">
                <img
                  src={image}
                  alt=""
                  className={
                    image.startsWith("data:image/")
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
                  {quiz.cardIds.length}{" "}
                  {quiz.cardIds.length === 1 ? "card" : "cards"}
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
