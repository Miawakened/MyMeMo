import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { v4 as uuidv4 } from "uuid";
import ROUTES from "../app/routes";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import {
  addQuiz,
  selectQuizzes 
} from "../features/quizzes/quizzesSlice";
import {
  addQuizId,
  addTopic,
  selectTopics,
  selectAccountTopics,
  setAccountTopics
} from "../features/topics/topicsSlice";
import { addCard } from "../features/cards/cardsSlice";
import { ALL_ICONS } from "../data/icons";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { accountApiFetch } from "../utils/accountApiFetch";
import StyledSelect from "./StyledSelect";


export default function NewQuizForm() {
  const location = useLocation();
  const presetTopicId = location.state?.topicId || "";
  const [name, setName] = useState("");
  const [cards, setCards] = useState([]);
  const [topicId, setTopicId] = useState(presetTopicId);
  const [quizIcon, setQuizIcon] = useState("");
  const [quizImage, setQuizImage] = useState("");
  const [quizImageError, setQuizImageError] = useState("");
  const quizImageInputRef = useRef(null);
  const [showTopicForm, setShowTopicForm] = useState(false);
  const [newTopicName, setNewTopicName] = useState("");
  const [newTopicIcon, setNewTopicIcon] = useState("");
  const [newTopicImage, setNewTopicImage] = useState("");
  const [newTopicImageFile, setNewTopicImageFile] = useState(null);
  const [newTopicImageError, setNewTopicImageError] = useState("");
  const [newTopicError, setNewTopicError] = useState("");
  const [isCreatingTopic, setIsCreatingTopic] = useState(false);
  const newTopicImageInputRef = useRef(null);
  const navigate = useNavigate();
  const { currentUser, apiUrl, showSaveNotice } = useOutletContext();
  const guestTopics = useSelector(selectTopics);
  const accountTopics = useSelector(selectAccountTopics);
  const guestQuizzes = useSelector(selectQuizzes);
  const topics = currentUser ? accountTopics : guestTopics;
  const topicOptions = Object.values(topics).map((topic) => ({
    value: topic.id,
    label: topic.name,
  }));
  const iconOptions = ALL_ICONS.map((icon) => ({
    value: icon.url,
    label: icon.name,
  }));
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [quizImageFile, setQuizImageFile] = useState(null);
  const dispatch = useDispatch();
  const [showGuestAccountPrompt, setShowGuestAccountPrompt] = useState(false);
  const guestAccountDialogRef = useRef(null);

  useEffect(() => {
    const dialog = guestAccountDialogRef.current;
  
    if (showGuestAccountPrompt && dialog && !dialog.open) {
      dialog.showModal();
    } else if (!showGuestAccountPrompt && dialog?.open) {
      dialog.close();
    }
  }, [showGuestAccountPrompt]);

  const handleSubmit = async (e) => {
    e.preventDefault();
  
    if (!name.trim() || !topicId) {
      setSaveError("Enter a quiz name and choose a topic.");
      return;
    }
  
    if (cards.some((card) => !card.front.trim() || !card.back.trim())) {
      setSaveError("Fill in both the question and answer for every card.");
      return;
    }
  
    if (!quizIcon && !quizImageFile && !quizImage) {
      setQuizImageError("Choose a gallery icon or upload an image for this quiz.");
      return;
    }
  
    setSaveError("");
  
    if (currentUser) {
      setIsSaving(true);
  
      try {
        const response = await accountApiFetch(`${apiUrl}/api/quizzes`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: name.trim(),
            topicId,
            icon: quizIcon || ALL_ICONS[0].url,
            cards: cards.map((card) => ({
              question: card.front.trim(),
              answer: card.back.trim(),
            })),
          }),
        });
  
        const data = await response.json();
  
        if (!response.ok) {
          throw new Error(data.error?.message || "Could not create the quiz.");
        }
  
        if (quizImageFile) {
          const imageForm = new FormData();
          imageForm.append("image", quizImageFile);
  
          const imageResponse = await accountApiFetch(
            `${apiUrl}/api/quizzes/${data.quiz.id}/image`,
            {
              method: "POST",
              credentials: "include",
              body: imageForm,
            }
          );
  
          const imageData = await imageResponse.json();
  
          if (!imageResponse.ok) {
            throw new Error(
              imageData.error?.message ||
                "The quiz and cards were saved, but the image upload failed."
            );
          }
        }
  
        showSaveNotice("Quiz saved to your account.");
        navigate(ROUTES.quizzesRoute());
      } catch (error) {
        setSaveError(requestErrorMessage(error, "Could not save the quiz."));
      } finally {
        setIsSaving(false);
      }
  
      return;
    }

    let shouldOfferAccountPrompt = false;

      try {
        shouldOfferAccountPrompt =
          Object.keys(guestQuizzes).length === 0 &&
          window.localStorage.getItem("mymemo:first-guest-quiz-prompt-shown") !== "true";
      } catch {
        shouldOfferAccountPrompt = Object.keys(guestQuizzes).length === 0;
      }
  
    const cardIds = [];
  
    cards.forEach((card) => {
      const cardId = uuidv4();
      dispatch(addCard({ id: cardId, front: card.front, back: card.back }));
      cardIds.push(cardId);
    });
  
    const quizId = uuidv4();
    dispatch(
      addQuiz({
        id: quizId,
        name: name.trim(),
        topicId,
        cardIds,
        icon: quizImage || quizIcon,
      })
    );
    dispatch(addQuizId({ id: quizId, topicId }));

        if (shouldOfferAccountPrompt) {
      try {
        window.localStorage.setItem("mymemo:first-guest-quiz-prompt-shown", "true");
      } catch {
        // The quiz is saved; continue even if this browser flag cannot be stored.
      }

      setShowGuestAccountPrompt(true);
      return;
    }

    showSaveNotice("Quiz saved on this device.");
    navigate(ROUTES.quizzesRoute());
  };

  const handleNewTopicImageChange = (event) => {
    const file = event.currentTarget.files?.[0] || null;
    setNewTopicImage("");
    setNewTopicImageFile(null);
    setNewTopicImageError("");
    setNewTopicError("");

    if (!file) {
      return;
    }

    const supportedTypes = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/octet-stream",
    ]);

    if (file.type && !supportedTypes.has(file.type)) {
      event.currentTarget.value = "";
      setNewTopicImageError("Use a JPEG, PNG, or WebP image for the topic cover.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      event.currentTarget.value = "";
      setNewTopicImageError("The topic image must be 2 MB or smaller.");
      return;
    }

    setNewTopicImageFile(file);

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setNewTopicImageFile(null);
        setNewTopicImageError("Could not read that image. Please choose it again.");
        return;
      }

      setNewTopicImage(reader.result);
      setNewTopicIcon("");
    };

    reader.onerror = () => {
      setNewTopicImageFile(null);
      setNewTopicImageError("Could not read that image. Please choose it again.");
    };

    reader.readAsDataURL(file);
  };

  const handleQuizImageChange = (event) => {
    const file = event.currentTarget.files?.[0];
    setQuizImageFile(file || null);

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        return;
      }

      setQuizImage(reader.result);
      setQuizIcon("");
      setQuizImageError("");
    };

    reader.readAsDataURL(file);
  };

  const handleCreateTopic = async (e) => {
    e.preventDefault();

    if (isCreatingTopic) {
      return;
    }

    const name = newTopicName.trim();
    const topicImage = newTopicImage || newTopicIcon;

    if (newTopicImageError) {
      return;
    }

    if (!name || (!topicImage && !newTopicImageFile)) {
      setNewTopicError("Enter a topic name and choose an icon or image.");
      return;
    }

    setNewTopicError("");
    setIsCreatingTopic(true);
    let createdAccountTopicId = null;

    try {
      let savedTopic;

      if (currentUser) {
        const response = await accountApiFetch(`${apiUrl}/api/topics`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            icon: newTopicIcon || ALL_ICONS[0].url,
          }),
        });
  
        const data = await response.json();
  
        if (!response.ok) {
          throw new Error(data.error?.message || "Could not create the topic.");
        }
  
        savedTopic = data.topic;

        createdAccountTopicId = savedTopic.id;

        if (newTopicImageFile) {
          const formData = new FormData();
          formData.append("image", newTopicImageFile);

          const imageResponse = await accountApiFetch(
            `${apiUrl}/api/topics/${savedTopic.id}/image`,
            {
              method: "POST",
              credentials: "include",
              body: formData,
            }
          );

          const imageData = await imageResponse.json();

          if (!imageResponse.ok) {
            throw new Error(
              imageData.error?.message || "Could not upload the topic image."
            );
          }

          savedTopic = imageData.topic;
        }

        dispatch(setAccountTopics([...Object.values(accountTopics), savedTopic]));
      } else {
        savedTopic = {
          id: uuidv4(),
          name,
          icon: topicImage,
        };
        dispatch(addTopic(savedTopic));
      }

      setTopicId(savedTopic.id);
      setNewTopicName("");
      setNewTopicIcon("");
      setNewTopicImage("");
      setNewTopicImageFile(null);
      setNewTopicImageError("");
      setNewTopicError("");
      if (newTopicImageInputRef.current) {
        newTopicImageInputRef.current.value = "";
      }
      setShowTopicForm(false);
    } catch (error) {
      let message = requestErrorMessage(error, "Could not create the topic.");

      if (currentUser && createdAccountTopicId) {
        try {
          const cleanupResponse = await accountApiFetch(
            `${apiUrl}/api/topics/${createdAccountTopicId}`,
            {
              method: "DELETE",
              credentials: "include",
            }
          );

          if (!cleanupResponse.ok) {
            message += " The incomplete topic may still be in your topic list.";
          }
        } catch {
          message += " The incomplete topic may still be in your topic list.";
        }
      }

      setNewTopicError(message);
    } finally {
      setIsCreatingTopic(false);
    }
  };

  const toggleNewTopicForm = () => {
    if (isCreatingTopic) {
      return;
    }

    if (showTopicForm) {
      setNewTopicName("");
      setNewTopicIcon("");
      setNewTopicImage("");
      setNewTopicImageFile(null);
      setNewTopicImageError("");
      setNewTopicError("");
      if (newTopicImageInputRef.current) {
        newTopicImageInputRef.current.value = "";
      }
    }

    setShowTopicForm((isOpen) => !isOpen);
  };

  const addCardInputs = (e) => {
    e.preventDefault();
    setCards(cards.concat({ front: "", back: "" }));
  };

  const removeCard = (e, index) => {
    e.preventDefault();
    setCards(cards.filter((card, i) => index !== i));
  };

  const updateCardState = (index, side, value) => {
    const newCards = cards.slice();
    newCards[index][side] = value;
    setCards(newCards);
  };

  return (
    <section className="new-quiz-page">
      <h1>Create a new quiz</h1>
      <form onSubmit={handleSubmit}>
      <label htmlFor="quiz-name">Quiz title</label>
        <input
          id="quiz-name"
          value={name}
          enterKeyHint="next"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                document.getElementById("quiz-topic-trigger")?.focus();
              }
            }}
          onChange={(e) => setName(e.currentTarget.value)}
        />
        <StyledSelect
          id="quiz-topic"
          label="Topic"
          value={topicId}
          options={topicOptions}
          onChange={setTopicId}
          placeholder="Topic"
          disabled={Boolean(presetTopicId)}
        />

        <StyledSelect
        id="quiz-icon"
        label="Choose an image for this quiz"
        value={quizIcon}
        options={iconOptions}
        placeholder="Choose an icon"
        onChange={(iconUrl) => {
          setQuizIcon(iconUrl);
          setQuizImage("");
          setQuizImageFile(null);
          setQuizImageError("");

          if (quizImageInputRef.current) {
            quizImageInputRef.current.value = "";
          }
        }}
      />

        <label htmlFor="quiz-image">Or upload your own quiz cover</label>
        <input
          ref={quizImageInputRef}
          id="quiz-image"
          type="file"
          accept="image/*"
          onChange={handleQuizImageChange}
        />
        {quizImage && (
          <div className="topic-image-confirmation">
            <p>Preview your quiz image</p>
            <img src={quizImage} alt="Preview of the selected quiz" />
          </div>
        )}
        {quizImageError && <p role="alert">{quizImageError}</p>}
        {saveError && <p role="alert">{saveError}</p>}

          <>
            <button
              type="button"
              className="new-topic-toggle"
              onClick={toggleNewTopicForm}
              disabled={isCreatingTopic}
            >
              {showTopicForm ? "Cancel new topic" : "Create a new topic"}
            </button>

            {showTopicForm && (
              <div className="new-quiz-topic-form">
                <label htmlFor="new-topic-name">New topic name</label>
                <input
                id="new-topic-name"
                  value={newTopicName}
                  enterKeyHint="next"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      document.getElementById("new-topic-icon-trigger")?.focus();
                    }
                  }}
                  onChange={(e) => setNewTopicName(e.currentTarget.value)}
                />

                <StyledSelect
                  id="new-topic-icon"
                  label="Choose a topic icon"
                  value={newTopicIcon}
                  options={iconOptions}
                  placeholder="Choose an icon"
                  onChange={(iconUrl) => {
                    setNewTopicIcon(iconUrl);
                    setNewTopicImage("");
                    setNewTopicImageFile(null);
                    setNewTopicImageError("");
                    setNewTopicError("");
                    if (newTopicImageInputRef.current) {
                      newTopicImageInputRef.current.value = "";
                    }
                  }}
                />
                <label htmlFor="new-topic-image">Or upload your own topic cover</label>
                <input
                  ref={newTopicImageInputRef}
                  id="new-topic-image"
                  type="file"
                  accept="image/*"
                  onChange={handleNewTopicImageChange}
                />
                {newTopicImageError && <p role="alert">{newTopicImageError}</p>}
                {newTopicError && <p role="alert">{newTopicError}</p>}

                <button
                  type="button"
                  onClick={handleCreateTopic}
                  disabled={isCreatingTopic}
                >
                  {isCreatingTopic ? "Saving topic…" : "Save topic"}
                </button>
              </div>
            )}
          </>
        {cards.length > 0 && (
  <h2 className="cards-heading">
    Cards <span>{cards.length}</span>
  </h2>
)}

    {cards.map((card, index) => (
      <div key={index} className="card-front-back">
        <label>
          <span>Question</span>
          <input
            id={`quiz-question-${index}`}
            enterKeyHint="next"
            value={card.front}
            onChange={(e) =>
              updateCardState(index, "front", e.currentTarget.value)
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                document.getElementById(`quiz-answer-${index}`)?.focus();
              }
            }}
            placeholder="e.g. What is JSX?"
          />
        </label>

        <label>
          <span>Answer</span>
          <input
          id={`quiz-answer-${index}`}
          enterKeyHint={index < cards.length - 1 ? "next" : "done"}
          value={card.back}
          onChange={(e) =>
            updateCardState(index, "back", e.currentTarget.value)
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();

              if (index < cards.length - 1) {
                document.getElementById(`quiz-question-${index + 1}`)?.focus();
              } else {
                event.currentTarget.blur();
              }
            }
          }}
          placeholder="e.g. A syntax extension..."
        />
        </label>

        <button
          className="delete-card-button"
          type="button"
          onClick={(e) => removeCard(e, index)}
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
        <div className="actions-container">
        <button type="button" onClick={addCardInputs}>Add a Card</button>
          <button type="submit">Create Quiz</button>
        </div>
      </form>
      <dialog
        ref={guestAccountDialogRef}
        className="guest-account-dialog"
        aria-labelledby="guest-account-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          guestAccountDialogRef.current?.close();
          setShowGuestAccountPrompt(false);
          navigate(ROUTES.quizzesRoute());
        }}
      >
        <h2 id="guest-account-dialog-title">Your quiz is saved on this device</h2>
        <p>
          Create an account to access your quizzes elsewhere. Guest quizzes can
          be lost if browser site data is cleared.
        </p>

        <div className="guest-account-dialog-actions">
          <button
            className="guest-account-create"
            type="button"
            onClick={() => {
              guestAccountDialogRef.current?.close();
              setShowGuestAccountPrompt(false);
              navigate("/sign-up");
            }}
          >
            Create account
          </button>

          <button
            className="guest-account-continue"
            type="button"
            onClick={() => {
              guestAccountDialogRef.current?.close();
              setShowGuestAccountPrompt(false);
              navigate(ROUTES.quizzesRoute());
            }}
          >
            Continue as guest
          </button>
        </div>
      </dialog>
    </section>
  );
}
