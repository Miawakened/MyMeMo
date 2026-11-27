import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams, Navigate,useNavigate } from "react-router-dom";
import ROUTES from "../../app/routes";
import { selectTopics, updateTopicIcon, deleteTopic, updateTopicName} from "./topicsSlice";
import { selectQuizzes, deleteQuiz } from "../quizzes/quizzesSlice";
import { deleteCard } from "../cards/cardsSlice";
import { ALL_ICONS } from "../../data/icons";
import { processImageFile } from "../../utils/imageUpload";

export default function Topic() {
  const topics = useSelector(selectTopics);
  const quizzes = useSelector(selectQuizzes);
  const { topicId } = useParams();
  const topic = topics[topicId];
  const dispatch = useDispatch();
  const navigate = useNavigate();
const [showImageOptions, setShowImageOptions] = useState(false);
const [pendingTopicIcon, setPendingTopicIcon] = useState(null);
const [isEditingTopicName, setIsEditingTopicName] = useState(false);
const [topicNameDraft, setTopicNameDraft] = useState(topic?.name || "");

const handleTopicImageUpload = async (event) => {
  const input = event.currentTarget;
  const file = input.files?.[0];

  if (!file) return;

  try {
    const processedImage = await processImageFile(file);
    setPendingTopicIcon(processedImage);
  } catch (error) {
    window.alert(error.message);
    input.value = "";
  }
};

const handleDeleteTopic = () => {
  const confirmed = window.confirm(
    `Delete "${topic.name}" and all its quizzes and cards? This cannot be undone.`
  );

  if (!confirmed) {
    return;
  }

  (topic.quizIds || []).forEach((quizId) => {
    const quiz = quizzes[quizId];

    if (!quiz) {
      return;
    }

    (quiz.cardIds || []).forEach((cardId) => {
      dispatch(deleteCard(cardId));
    });

    dispatch(deleteQuiz(quizId));
  });

  dispatch(deleteTopic(topicId));
  navigate(ROUTES.topicsRoute());
};

const handleSaveTopicName = () => {
  const name = topicNameDraft.trim();

  if (!name) return;

  dispatch(updateTopicName({ topicId, name }));
  setTopicNameDraft(name);
  setIsEditingTopicName(false);
};

  if(!topic) {
    return <Navigate to={ROUTES.topicsRoute()} replace/>
  }
  
  const quizzesForTopic = topic.quizIds.map((quizId) => quizzes[quizId]);

  return (
    <section>
      <div className="topic-image-actions">
  <button
    type="button"
    className="topic-icon-button"
    onClick={() => setShowImageOptions((isOpen) => !isOpen)}
    aria-label="Change topic image"
  >
    <img src={topic.icon} alt="" className="topic-icon" />
  </button>

  <button
    type="button"
    className="delete-topic-button"
    onClick={handleDeleteTopic}
    title="Delete the topic"
    aria-label="Delete the topic"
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

        {showImageOptions && (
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
              onClick={() => {
                setPendingTopicIcon(icon.url);
              }}
        >
          <img src={icon.url} alt="" />
        </button>
      ))}
    </div>

    <label htmlFor="topic-image">Upload your own image</label>
    <input
      id="topic-image"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      onChange={handleTopicImageUpload}
    />

{pendingTopicIcon && (
  <div className="topic-image-confirmation">
    <p>Preview your new image</p>
    <img src={pendingTopicIcon} alt="Preview of the selected topic" />

    <button
      type="button"
      onClick={() => {
        dispatch(updateTopicIcon({ topicId, icon: pendingTopicIcon }));
        setPendingTopicIcon(null);
        setShowImageOptions(false);
      }}
    >
      Save image
    </button>

    <button
      type="button"
      onClick={() => {
        setPendingTopicIcon(null);
        setShowImageOptions(false);
      }}
    >
      Cancel
    </button>
  </div>
)}
  </div>
)}
      <div className="topic-title-row">
  {isEditingTopicName ? (
    <>
      <input
        className="topic-name-edit-input"
        value={topicNameDraft}
        onChange={(event) => setTopicNameDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            handleSaveTopicName();
          }
        }}
        aria-label="Topic name"
        autoFocus
      />

      {topicNameDraft.trim() &&
        topicNameDraft.trim() !== topic.name && (
          <button
            type="button"
            className="topic-name-save-button"
            onClick={handleSaveTopicName}
          >
            Save
          </button>
        )}
    </>
  ) : (
    <>
      <h1>{topic.name}</h1>
      <button
        type="button"
        className="delete-topic-button"
        onClick={() => {
          setTopicNameDraft(topic.name);
          setIsEditingTopicName(true);
        }}
        title="Rename the topic"
        aria-label="Rename the topic"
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
      <ul className="topic-quizzes-grid">
  {quizzesForTopic.map((quiz) => (
    <li className="topic-quiz-card" key={quiz.id}>
      <Link
        to={ROUTES.quizRoute(quiz.id)}
        className="topic-quiz-link"
      >
        <div className="topic-quiz-cover">
          <img
            src={quiz.icon || ALL_ICONS[0].url}
            alt=""
            className={
              (quiz.icon || ALL_ICONS[0].url).startsWith("data:image/")
                ? "topic-quiz-image-custom"
                : "topic-quiz-image-default"
            }
          />
        </div>

        <div className="topic-quiz-info">
          <h2>{quiz.name}</h2>
          <p>
            {quiz.cardIds.length}{" "}
            {quiz.cardIds.length === 1 ? "card" : "cards"}
          </p>
          <span className="topic-quiz-arrow" aria-hidden="true">
            ›
          </span>
        </div>
      </Link>
    </li>
  ))}

  <li className="topic-quiz-card topic-create-quiz-card">
    <Link
      to={ROUTES.newQuizRoute()}
      state={{ topicId: topic.id }}
      className="topic-create-quiz-link"
    >
      <span className="topic-create-quiz-plus" aria-hidden="true">+</span>
      <span>Create a new quiz</span>
    </Link>
  </li>
</ul>
    </section>
  );
}
