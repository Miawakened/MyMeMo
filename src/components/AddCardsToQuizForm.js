import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import ROUTES from "../app/routes";
import { v4 as uuidv4 } from "uuid";
import { ALL_ICONS } from "../data/icons";
import {
  selectQuizzes,
  setQuizCardIds,
  deleteQuiz,
  updateQuizName,
  updateQuizTopic,
  updateQuizIcon
} from "../features/quizzes/quizzesSlice";
import {
  addQuizId,
  addTopic,
  removeQuizId,
  selectTopics,
} from "../features/topics/topicsSlice";
import {
  addCard,
  deleteCard,
  selectCards,
  updateCard as updateCardAction,
} from "../features/cards/cardsSlice";
import { processImageFile } from "../utils/imageUpload";

export default function AddCardsToQuizForm() {
  const { quizId } = useParams();
  const quiz = useSelector(selectQuizzes)[quizId];
  const topics = useSelector(selectTopics);
  const allCards = useSelector(selectCards);

  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [cards, setCards] = useState(() => {
    const existingCards = quiz
      ? quiz.cardIds.map((cardId) => allCards[cardId]).filter(Boolean)
      : [];
  
    return existingCards.length > 0
      ? existingCards
      : [{ id: null, front: "", back: "" }];
  });

const [isEditingQuizName, setIsEditingQuizName] = useState(false);
const [quizNameDraft, setQuizNameDraft] = useState(quiz?.name || "");
const [showQuizImageOptions, setShowQuizImageOptions] = useState(false);
const [pendingQuizIcon, setPendingQuizIcon] = useState(null);
const [topicId, setTopicId] = useState(quiz?.topicId || "");
const [isCreatingTopic, setIsCreatingTopic] = useState(false);
const [newTopicNameDraft, setNewTopicNameDraft] = useState("");

  const updateCard = (index, side, value) => {
    setCards(
      cards.map((card, cardIndex) =>
        cardIndex === index ? { ...card, [side]: value } : card
      )
    );
  };

  const addCardField = () => {
    setCards([...cards, { id: null, front: "", back: "" }]);
  };

  const removeCardField = (index) => {
    setCards(cards.filter((_, cardIndex) => cardIndex !== index));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    let destinationTopicId = topicId;

if (isCreatingTopic) {
  const newTopicName = newTopicNameDraft.trim();
  if (!newTopicName) return;

  destinationTopicId = uuidv4();

  dispatch(
    addTopic({
      id: destinationTopicId,
      name: newTopicName,
      icon: ALL_ICONS[0].url,
    })
  );
}
  
    const cardIds = cards.map((card) => {
      if (card.id) {
        dispatch(
          updateCardAction({
            id: card.id,
            front: card.front,
            back: card.back,
          })
        );
  
        return card.id;
      }
  
      const id = uuidv4();
      dispatch(addCard({ id, front: card.front, back: card.back }));
      return id;
    });
  
    const removedCardIds = quiz.cardIds.filter(
      (cardId) => !cardIds.includes(cardId)
    );
  
    removedCardIds.forEach((cardId) => {
      dispatch(deleteCard(cardId));
    });

    dispatch(setQuizCardIds({ quizId, cardIds }));
  
    if (destinationTopicId !== quiz.topicId) {
      if (quiz.topicId) {
        dispatch(removeQuizId({ topicId: quiz.topicId, quizId }));
      }
    
      dispatch(addQuizId({ id: quizId, topicId: destinationTopicId }));
      dispatch(updateQuizTopic({ quizId, topicId: destinationTopicId }));
    }
    if (topicId !== quiz.topicId) {
      if (quiz.topicId) {
        dispatch(removeQuizId({ topicId: quiz.topicId, quizId }));
      }
    
      dispatch(addQuizId({ id: quizId, topicId }));
      dispatch(updateQuizTopic({ quizId, topicId }));
    }
    navigate(ROUTES.quizRoute(quizId));
  };

  const handleDeleteQuiz = () => {
    const confirmed = window.confirm(
      `Delete "${quiz.name}" and all its cards? This cannot be undone.`
    );
  
    if (!confirmed) return;
  
    quiz.cardIds.forEach((cardId) => dispatch(deleteCard(cardId)));
    dispatch(deleteQuiz(quizId));
  
    if (quiz.topicId) {
      dispatch(removeQuizId({ topicId: quiz.topicId, quizId }));
      navigate(ROUTES.topicRoute(quiz.topicId));
    } else {
      navigate(ROUTES.quizzesRoute());
    }
  };

  const handleSaveQuizName = () => {
    const name = quizNameDraft.trim();
  
    if (!name) return;
  
    dispatch(updateQuizName({ quizId, name }));
    setQuizNameDraft(name);
    setIsEditingQuizName(false);
  };
  const handleQuizImageUpload = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
  
    if (!file) return;
  
    try {
      const processedImage = await processImageFile(file);
      setPendingQuizIcon(processedImage);
    } catch (error) {
      window.alert(error.message);
      input.value = "";
    }
  };
  
  const handleSaveQuizImage = () => {
    if (!pendingQuizIcon) return;
  
    dispatch(updateQuizIcon({ quizId, icon: pendingQuizIcon }));
    setPendingQuizIcon(null);
    setShowQuizImageOptions(false);
  };

  if (!quiz) {
    return <Navigate to={ROUTES.quizzesRoute()} replace />;
  }

  return (
    <section className="add-cards-page">
      <Link className="back-link" to={ROUTES.quizRoute(quizId)}>
        ← Back to quiz
      </Link>

      <button
  type="button"
  className="topic-icon-button"
  onClick={() => setShowQuizImageOptions((open) => !open)}
  aria-label="Change quiz image"
  title="Change quiz image"
>
  <img
    src={quiz.icon || ALL_ICONS[0].url}
    alt=""
    className="topic-icon"
  />
</button>

{showQuizImageOptions && (
  <div className="topic-image-options">
    <p>Choose a default icon</p>

    <div className="topic-icon-choices">
      {ALL_ICONS.map((icon) => (
        <button
          key={icon.name}
          type="button"
          className="topic-icon-choice"
          title={icon.name}
          aria-label={`Use ${icon.name} icon`}
          onClick={() => setPendingQuizIcon(icon.url)}
        >
          <img src={icon.url} alt="" />
        </button>
      ))}
    </div>

    <label htmlFor="quiz-image">Upload your own image</label>
    <input
      id="quiz-image"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      onChange={handleQuizImageUpload}
    />

    {pendingQuizIcon && (
      <div className="topic-image-confirmation">
        <p>Preview your new image</p>
        <img src={pendingQuizIcon} alt="Preview of the selected quiz icon" />
        <button type="button" onClick={handleSaveQuizImage}>
          Save image
        </button>
        <button
          type="button"
          onClick={() => {
            setPendingQuizIcon(null);
            setShowQuizImageOptions(false);
          }}
        >
          Cancel
        </button>
      </div>
    )}
  </div>
)}

      <div className="add-cards-title-row">
          <div className="add-cards-title-edit">
            {isEditingQuizName ? (
              <>
                <h1>Add cards to</h1>
                <input
                  className="quiz-name-edit-input"
                  value={quizNameDraft}
                  onChange={(event) => setQuizNameDraft(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleSaveQuizName();
                    }
                  }}
                  aria-label="Quiz name"
                  autoFocus
                />
                {quizNameDraft.trim() &&
                  quizNameDraft.trim() !== quiz.name && (
                    <button
                      type="button"
                      className="save-quiz-name-button"
                      onClick={handleSaveQuizName}
                    >
                      Save
                    </button>
                  )}
              </>
            ) : (
              <>
                <h1>Add cards to {quiz.name}</h1>
                <button
                  type="button"
                  className="delete-topic-button"
                  onClick={() => {
                    setQuizNameDraft(quiz.name);
                    setIsEditingQuizName(true);
                  }}
                  title="Rename the quiz"
                  aria-label="Rename the quiz"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="m14.5 6.5 3 3M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0-3-3L5.2 16.1 4 20Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className="delete-topic-button"
            onClick={handleDeleteQuiz}
            title="Delete the quiz"
            aria-label="Delete the quiz"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3M3 7h18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      <p className="form-description">
        Add questions and answers to this quiz.
      </p>

      <form onSubmit={handleSubmit}>
      {isCreatingTopic ? (
        <>
          <label htmlFor="new-topic-name">New topic name</label>
          <input
            id="new-topic-name"
            value={newTopicNameDraft}
            onChange={(event) =>
              setNewTopicNameDraft(event.currentTarget.value)
            }
            placeholder="New topic name"
            required
            autoFocus
          />
          <button
            type="button"
            onClick={() => {
              setIsCreatingTopic(false);
              setNewTopicNameDraft("");
            }}
          >
            Choose an existing topic
          </button>
        </>
      ) : (
        <>
          <label htmlFor="quiz-topic">Topic</label>
          <select
            id="quiz-topic"
            value={topicId}
            onChange={(event) => setTopicId(event.currentTarget.value)}
            required
          >
            <option value="" disabled>
              Select a topic
            </option>
            {Object.values(topics).map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => setIsCreatingTopic(true)}>
            + Create new topic
          </button>
        </>
      )}
        <h2 className="cards-heading">Cards <span>{cards.length}</span></h2>

        {cards.map((card, index) => (
          <div className="card-front-back" key={index}>
            <label>
              <span>Question</span>
              <input
                value={card.front}
                onChange={(event) =>
                  updateCard(index, "front", event.currentTarget.value)
                }
                placeholder="e.g. What is JSX?"
                required
              />
            </label>

            <label>
              <span>Answer</span>
              <input
                value={card.back}
                onChange={(event) =>
                  updateCard(index, "back", event.currentTarget.value)
                }
                placeholder="e.g. A syntax extension..."
                required
              />
            </label>

            <button
            className="delete-card-button"
            type="button"
            onClick={() => removeCardField(index)}
            aria-label={`Remove card ${index + 1}`}
            title="Remove card"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3M3 7h18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          </div>
        ))}

        <div className="form-actions">
          <button type="button" onClick={addCardField}>
            + Add another card
          </button>

          <button type="submit">Save</button>
        </div>
      </form>
    </section>
  );
}