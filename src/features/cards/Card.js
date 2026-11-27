import React, { useState } from "react";
import { useSelector } from "react-redux";
import { selectCardById } from "./cardsSlice";

export default function Card({ id }) {
  const card = useSelector((state) => selectCardById(state, id));
  const [flipped, setFlipped] = useState(false);
  const [hasFlipped, setHasFlipped] = useState(false);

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
        aria-label={flipped ? "Show question" : "Show answer"}
      >
        <span className="card-inner">
          <span className="card-face card-front">{card.front}</span>
          <span className="card-face card-back">{card.back}</span>
        </span>
      </button>
    </li>
  );
}
