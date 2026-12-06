import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Link,
  useParams,
  Navigate,
  useOutletContext,
} from "react-router-dom";
import Card from "../cards/Card";
import ROUTES from "../../app/routes";
import {
  selectQuizzes,
  selectAccountQuizzes,
  setAccountQuizzes,
} from "./quizzesSlice";
import { selectTopics, selectAccountTopics } from "../topics/topicsSlice";
import { selectCards } from "../cards/cardsSlice";
import { requestErrorMessage } from "../../utils/requestErrorMessage";
import { accountApiFetch } from "../../utils/accountApiFetch";

export default function Quiz() {
  const { currentUser, authLoading, apiUrl } = useOutletContext();
  const { quizId } = useParams();
  const dispatch = useDispatch();

  const guestQuizzes = useSelector(selectQuizzes);
  const accountQuizzes = useSelector(selectAccountQuizzes);
  const guestTopics = useSelector(selectTopics);
  const accountTopics = useSelector(selectAccountTopics);
  const guestCards = useSelector(selectCards);

  const [accountCards, setAccountCards] = useState([]);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountDataLoaded, setAccountDataLoaded] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const swipeStartRef = useRef(null);
const suppressCardClickRef = useRef(false);

  useEffect(() => {
    if (authLoading) return;

    if (!currentUser) {
      setAccountCards([]);
      setAccountError("");
      setAccountLoading(false);
      setAccountDataLoaded(true);
      return;
    }
    setAccountDataLoaded(false);
    let cancelled = false;

    const loadAccountQuizAndCards = async () => {
      setAccountLoading(true);
      setAccountError("");

      try {
        const [quizzesResponse, cardsResponse] = await Promise.all([
          accountApiFetch(`${apiUrl}/api/quizzes`, {
            credentials: "include",
          }),
          accountApiFetch(`${apiUrl}/api/quizzes/${quizId}/cards`, {
            credentials: "include",
          }),
        ]);

        const [quizzesData, cardsData] = await Promise.all([
          quizzesResponse.json(),
          cardsResponse.json(),
        ]);

        if (!quizzesResponse.ok) {
          throw new Error(
            quizzesData.error?.message || "Could not load this quiz."
          );
        }

        if (!cardsResponse.ok) {
          throw new Error(
            cardsData.error?.message || "Could not load this quiz's cards."
          );
        }

        if (cancelled) return;

        dispatch(setAccountQuizzes(quizzesData.quizzes));

        setAccountCards(
          cardsData.cards.map((card) => ({
            id: card.id,
            front: card.question,
            back: card.answer,
          }))
        );
      } catch (error) {
        if (!cancelled) {
          setAccountError(
            requestErrorMessage(error, "Could not load this quiz and its cards.")
          );
        }
      } finally {
        if (!cancelled) {
          setAccountLoading(false);
          setAccountDataLoaded(true);
        }
      }
    };

    loadAccountQuizAndCards();

    return () => {
      cancelled = true;
    };
  }, [apiUrl, authLoading, currentUser, dispatch, quizId]);

  useEffect(() => {
    setCurrentCardIndex(0);
  }, [quizId]);

  const quizzes = currentUser ? accountQuizzes : guestQuizzes;
  const topics = currentUser ? accountTopics : guestTopics;
  const quiz = quizzes[quizId];

  if (authLoading || (currentUser && !accountDataLoaded)) {
    return <p>Loading quiz...</p>;
  }

  if (currentUser && accountError) {
    return (
      <section className="quiz-study-page">
        <p role="alert">{accountError}</p>
        <Link to={ROUTES.quizzesRoute()}>Back to quizzes</Link>
      </section>
    );
  }

  if (!quiz) {
    return <Navigate to={ROUTES.quizzesRoute()} replace />;
  }

  const topicName = currentUser
    ? quiz.topic_name || topics[quiz.topicId]?.name
    : topics[quiz.topicId]?.name;

  const cards = currentUser
    ? accountCards
    : (quiz.cardIds || [])
        .map((cardId) => guestCards[cardId])
        .filter(Boolean);

  const totalCards = cards.length;

  const showPreviousCard = () => {
    setCurrentCardIndex((index) => (index > 0 ? index - 1 : totalCards - 1));
  };

  const showNextCard = () => {
    setCurrentCardIndex((index) => (index < totalCards - 1 ? index + 1 : 0));
  };

const handleCarouselPointerDown = (event) => {
  if (event.pointerType !== "touch" || totalCards < 2) return;

  swipeStartRef.current = {
    x: event.clientX,
    y: event.clientY,
  };
  suppressCardClickRef.current = false;
};

const handleCarouselPointerUp = (event) => {
  const start = swipeStartRef.current;
  swipeStartRef.current = null;

  if (!start || event.pointerType !== "touch") return;

  const deltaX = event.clientX - start.x;
  const deltaY = event.clientY - start.y;

  if (Math.abs(deltaX) < 50 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

  suppressCardClickRef.current = true;

  if (deltaX < 0) {
    showNextCard(); 
  } else {
    showPreviousCard(); 
  }
};

const handleCarouselClickCapture = (event) => {
  if (!suppressCardClickRef.current) return;


  event.preventDefault();
  event.stopPropagation();
  suppressCardClickRef.current = false;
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
            {topicName ? ` · ${topicName}` : ""}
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
        <div
        className="quiz-card-carousel"
        onPointerDown={handleCarouselPointerDown}
        onPointerUp={handleCarouselPointerUp}
        onPointerCancel={() => {
          swipeStartRef.current = null;
        }}
        onClickCapture={handleCarouselClickCapture}
      >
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
            <Card
              key={cards[currentCardIndex].id}
              id={cards[currentCardIndex].id}
              cardData={currentUser ? cards[currentCardIndex] : undefined}
            />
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