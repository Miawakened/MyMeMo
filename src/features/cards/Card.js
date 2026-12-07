import React, { useState } from "react";
import { useSelector } from "react-redux";
import { selectCardById } from "./cardsSlice";

export default function Card({ id, cardData }) {
  const storedCard = useSelector((state) => selectCardById(state, id));
  const card = cardData || storedCard;
  const [flipped, setFlipped] = useState(false);
  const [hasFlipped, setHasFlipped] = useState(false);

  if (!card) {
    return <li>Card unavailable.</li>;
  }

  return (
    <li>
      <button
        type="button"
        className={`card ${flipped ? "is-flipped" : ""} ${
          hasFlipped ? "has-flipped" : ""
        }`}
        onClick={() => {
          setFlipped(!flipped);
          setHasFlipped(true);
        }}
        aria-label={
          flipped
            ? `Answer: ${card.back}. Show question.`
            : `Question: ${card.front}. Show answer.`
        }
      >
        <span className="card-inner">
        <span className="card-face card-front">
          <span className="card-text">{card.front}</span>
        </span>
        <span className="card-face card-back">
          <span className="card-text">{card.back}</span>
        </span>
        </span>
      </button>
    </li>
  );
}