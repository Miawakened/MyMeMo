import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  Link,
  useParams,
  Navigate,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import ROUTES from "../../app/routes";
import {
  selectTopics,
  selectAccountTopics,
  setAccountTopics,
  updateTopicIcon,
  deleteTopic,
  updateTopicName,
} from "./topicsSlice";
import {
  selectQuizzes,
  selectAccountQuizzes,
  setAccountQuizzes,
  deleteQuiz,
} from "../quizzes/quizzesSlice";
import { deleteCard } from "../cards/cardsSlice";
import { ALL_ICONS } from "../../data/icons";
import { accountApiFetch } from "../../utils/accountApiFetch";
import { processImageFile } from "../../utils/imageUpload";
import { requestErrorMessage } from "../../utils/requestErrorMessage";

export default function Topic() {
  const { currentUser, authLoading, apiUrl, showSaveNotice } = useOutletContext();
  const guestTopics = useSelector(selectTopics);
  const accountTopics = useSelector(selectAccountTopics);
  const topics = currentUser ? accountTopics : guestTopics;
  const guestQuizzes = useSelector(selectQuizzes);
const accountQuizzes = useSelector(selectAccountQuizzes);
const quizzes = currentUser ? accountQuizzes : guestQuizzes;
  const { topicId } = useParams();
  const topic = topics[topicId];
  const dispatch = useDispatch();
  const navigate = useNavigate();
const [showImageOptions, setShowImageOptions] = useState(false);
const [pendingTopicIcon, setPendingTopicIcon] = useState(null);
const [selectedImageFile, setSelectedImageFile] = useState(null);
const [isSavingImage, setIsSavingImage] = useState(false);
const [imageSaveError, setImageSaveError] = useState("");
const [isEditingTopicName, setIsEditingTopicName] = useState(false);
const [topicNameDraft, setTopicNameDraft] = useState(topic?.name || "");
const [topicActionError, setTopicActionError] = useState("");


useEffect(() => {
  if (!currentUser || authLoading) return;

  let cancelled = false;

  const loadAccountQuizzes = async () => {
    try {
      const response = await accountApiFetch(`${apiUrl}/api/quizzes`, {
        credentials: "include",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Could not load quizzes.");
      }

      if (!cancelled) {
        dispatch(setAccountQuizzes(data.quizzes));
      }
    } catch (error) {
      if (!cancelled) {
        setTopicActionError(requestErrorMessage(error, "Could not load quizzes."));
      }
    }
  };

  loadAccountQuizzes();

  return () => {
    cancelled = true;
  };
}, [currentUser, authLoading, apiUrl, dispatch]);

const handleTopicImageUpload = async (event) => {
  const input = event.currentTarget;
  const file = input.files?.[0];

  if (!file) return;

  try {
    const processedImage = await processImageFile(file);
    setPendingTopicIcon(processedImage.preview);
    setSelectedImageFile(processedImage.file);
  } catch (error) {
    window.alert(error.message);
    input.value = "";
  }
};

const handleSaveTopicImage = async () => {
  if (!pendingTopicIcon) return;

  if (!currentUser) {
    dispatch(updateTopicIcon({ topicId, icon: pendingTopicIcon }));
    setPendingTopicIcon(null);
    setSelectedImageFile(null);
    setShowImageOptions(false);
    showSaveNotice("Topic image saved on this device.");
    return;
  }

  setIsSavingImage(true);
  setImageSaveError("");

  try {
    let response;

    if (selectedImageFile) {
      const formData = new FormData();
      formData.append("image", selectedImageFile);

      response = await accountApiFetch(`${apiUrl}/api/topics/${topicId}/image`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });
    } else {
      response = await accountApiFetch(`${apiUrl}/api/topics/${topicId}/icon`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ icon: pendingTopicIcon }),
      });
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || "Could not save the topic image.");
    }

    const updatedTopics = Object.values(accountTopics).map((item) =>
      item.id === topicId ? { ...item, ...data.topic } : item
    );
    dispatch(setAccountTopics(updatedTopics));

    setPendingTopicIcon(null);
    setSelectedImageFile(null);
    setShowImageOptions(false);
    showSaveNotice("Topic image saved to your account.");
  } catch (error) {
    setImageSaveError(requestErrorMessage(error, "Could not save the topic image."));
  } finally {
    setIsSavingImage(false);
  }
};

const handleDeleteTopic = async () => {
  const confirmed = window.confirm(
    `Delete "${topic.name}" and all its quizzes and cards? This cannot be undone.`
  );

  if (!confirmed) return;

  setTopicActionError("");

  if (currentUser) {
    try {
      const response = await accountApiFetch(`${apiUrl}/api/topics/${topicId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error?.message || "Could not delete the topic.");
      }

      dispatch(
        setAccountTopics(
          Object.values(accountTopics).filter((item) => item.id !== topicId)
        )
      );
      dispatch(
        setAccountQuizzes(
          Object.values(accountQuizzes).filter(
            (quiz) => quiz.topicId !== topicId
          )
        )
      );
      navigate(ROUTES.topicsRoute());
    } catch (error) {
      setTopicActionError(requestErrorMessage(error, "Could not delete the topic."));
    }

    return;
  }

  (topic.quizIds || []).forEach((quizId) => {
    const quiz = guestQuizzes[quizId];
    if (!quiz) return;

    (quiz.cardIds || []).forEach((cardId) => {
      dispatch(deleteCard(cardId));
    });

    dispatch(deleteQuiz(quizId));
  });

  dispatch(deleteTopic(topicId));
  navigate(ROUTES.topicsRoute());
};

const handleSaveTopicName = async () => {
  const name = topicNameDraft.trim();
  if (!name) return;

  setTopicActionError("");

  if (!currentUser) {
    dispatch(updateTopicName({ topicId, name }));
    setTopicNameDraft(name);
    setIsEditingTopicName(false);
    showSaveNotice("Topic name saved on this device.");
    return;
  }

  try {
    const response = await accountApiFetch(`${apiUrl}/api/topics/${topicId}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || "Could not rename the topic.");
    }

    dispatch(
      setAccountTopics(
        Object.values(accountTopics).map((item) =>
          item.id === topicId ? { ...item, ...data.topic } : item
        )
      )
    );
    setTopicNameDraft(name);
    setIsEditingTopicName(false);
    showSaveNotice("Topic name saved to your account.");
  } catch (error) {
    setTopicActionError(requestErrorMessage(error, "Could not rename the topic."));
  }
};

if (authLoading) {
  return <p>Loading topic...</p>;
}

if (!topic) {
    return <Navigate to={ROUTES.topicsRoute()} replace/>
  }

  const topicImageSrc = topic.image_key
  ? `${apiUrl}/api/topics/${topic.id}/image?v=${encodeURIComponent(topic.image_key)}`
  : topic.icon || ALL_ICONS[0].url;
  
  const quizzesForTopic = currentUser
  ? Object.values(accountQuizzes).filter(
      (quiz) => quiz.topicId === topicId
    )
  : (topic.quizIds || [])
      .map((quizId) => guestQuizzes[quizId])
      .filter(Boolean);

  return (
    <section>
      <div className="topic-image-actions">
  <button
    type="button"
    className="topic-icon-button"
    onClick={() => setShowImageOptions((isOpen) => !isOpen)}
    aria-label="Change topic image"
  >
<img
  crossOrigin={topic.image_key ? "use-credentials" : undefined}
  src={topicImageSrc}
  alt=""
  className="topic-icon"
/>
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
                setSelectedImageFile(null);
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
    {imageSaveError && <p role="alert">{imageSaveError}</p>}
    <button
      type="button"
      onClick={handleSaveTopicImage}
      disabled={isSavingImage}
    >
      {isSavingImage ? "Saving..." : "Save image"}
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
{topicActionError && <p role="alert">{topicActionError}</p>}
      <ul className="topic-quizzes-grid">
  {quizzesForTopic.map((quiz) => (
    <li className="topic-quiz-card" key={quiz.id}>
      <Link
        to={ROUTES.quizRoute(quiz.id)}
        className="topic-quiz-link"
      >
        <div className="topic-quiz-cover">
        <img
          crossOrigin={quiz.image_key ? "use-credentials" : undefined}
          src={
            quiz.image_key
              ? `${apiUrl}/api/quizzes/${quiz.id}/image?v=${encodeURIComponent(quiz.image_key)}`
              : quiz.icon || ALL_ICONS[0].url
          }
          alt=""
          className={
            quiz.image_key ||
            (quiz.icon || ALL_ICONS[0].url).startsWith("data:image/")
              ? "topic-quiz-image-custom"
              : "topic-quiz-image-default"
          }
        />
        </div>

        <div className="topic-quiz-info">
          <h2>{quiz.name}</h2>
          <p>
          {currentUser
          ? Number(quiz.card_count || 0)
          : (quiz.cardIds || []).length}{" "}
        {(currentUser
          ? Number(quiz.card_count || 0)
          : (quiz.cardIds || []).length) === 1
          ? "card"
          : "cards"}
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
