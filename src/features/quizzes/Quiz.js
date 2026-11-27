import React, { useState } from "react";
import { useSelector } from "react-redux";
import { Link, useParams, Navigate } from "react-router-dom";
import Card from "../cards/Card";
import ROUTES from "../../app/routes";
import { selectQuizzes } from "./quizzesSlice";
import { selectTopics } from "../topics/topicsSlice";

export default function Quiz() {
  const quizzes = useSelector(selectQuizzes);
  const topics = useSelector(selectTopics);
  const { quizId } = useParams();
  const quiz = quizzes[quizId];
  const topic = quiz ? topics[quiz.topicId] : null;
  const [currentCardIndex, setCurrentCardIndex] = useState(0);

  if (!quiz) {
    return <Navigate to={ROUTES.quizzesRoute()} replace />;
  }

  const totalCards = quiz.cardIds.length;
  const currentCardId = quiz.cardIds[currentCardIndex];

  const showPreviousCard = () => {
    setCurrentCardIndex((index) => (index > 0 ? index - 1 : totalCards - 1));
  };

  const showNextCard = () => {
    setCurrentCardIndex((index) => (index < totalCards - 1 ? index + 1 : 0));
  };

  return (
    <section className="quiz-study-page">
      <div className="quiz-study-topbar">
  <Link to={ROUTES.quizzesRoute()} className="back-link">
    ← Back to quizzes
  </Link>

  <div className="quiz-study-heading">
    <h1>{quiz.name}</h1>
    <p className="quiz-summary">
      {totalCards} {totalCards === 1 ? "card" : "cards"}
      {topic ? ` · ${topic.name}` : ""}
    </p>
  </div>

  <Link
    to={ROUTES.addCardsRoute(quiz.id)}
    className="quiz-study-settings-button"
    title="Open quiz settings"
    aria-label={`Open settings for ${quiz.name}`}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </Link>
</div>

<p className="quiz-card-count">
  Card {totalCards > 0 ? currentCardIndex + 1 : 0} of {totalCards}
</p>

{totalCards > 0 ? (
  <div className="quiz-card-carousel">
    <button
      type="button"
      className="quiz-carousel-arrow"
      onClick={showPreviousCard}
      aria-label="Previous card"
      disabled={totalCards < 2}
    >
      ‹
    </button>

    <ul className="cards-list">
      <Card key={currentCardId} id={currentCardId} />
    </ul>

    <button
      type="button"
      className="quiz-carousel-arrow"
      onClick={showNextCard}
      aria-label="Next card"
      disabled={totalCards < 2}
    >
      ›
    </button>
  </div>
) : (
  <p>This quiz has no cards yet.</p>
)}
    </section>
  );
}