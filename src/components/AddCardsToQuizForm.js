import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useNavigate, useParams, useOutletContext } from "react-router-dom";
import ROUTES from "../app/routes";
import { v4 as uuidv4 } from "uuid";
import { ALL_ICONS } from "../data/icons";
import {
  selectQuizzes,
  setQuizCardIds,
  deleteQuiz,
  updateQuizName,
  updateQuizTopic,
  updateQuizIcon,
  selectAccountQuizzes,
  setAccountQuizzes
} from "../features/quizzes/quizzesSlice";
import {
  addQuizId,
  addTopic,
  removeQuizId,
  selectTopics,
  selectAccountTopics,
  setAccountTopics
} from "../features/topics/topicsSlice";
import {
  addCard,
  deleteCard,
  selectCards,
  updateCard as updateCardAction,
} from "../features/cards/cardsSlice";
import { processImageFile } from "../utils/imageUpload";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { accountApiFetch } from "../utils/accountApiFetch";
import StyledSelect from "./StyledSelect";

export default function AddCardsToQuizForm() {
  const { quizId } = useParams();
  const { currentUser, authLoading, apiUrl, showSaveNotice } = useOutletContext();

const guestQuiz = useSelector((state) => selectQuizzes(state)[quizId]);
const accountQuizzes = useSelector(selectAccountQuizzes);
const accountQuiz = accountQuizzes[quizId];
const quiz = currentUser ? accountQuiz : guestQuiz;

const guestTopics = useSelector(selectTopics);
const accountTopics = useSelector(selectAccountTopics);
const topics = currentUser ? accountTopics : guestTopics;
const topicOptions = Object.values(topics).map((topic) => ({
  value: topic.id,
  label: topic.name,
}));
const allCards = useSelector(selectCards);

  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [cards, setCards] = useState([{ id: null, front: "", back: "" }]);
  const cardsDraftDirtyRef = useRef(false);
  const [savedAccountCardIds, setSavedAccountCardIds] = useState([]);
  const [cardsLoading, setCardsLoading] = useState(true);
  const [cardsLoadError, setCardsLoadError] = useState("");
  const [cardsSaveError, setCardsSaveError] = useState("");
  const [isSavingCards, setIsSavingCards] = useState(false);

const [isEditingQuizName, setIsEditingQuizName] = useState(false);
const [quizNameDraft, setQuizNameDraft] = useState(quiz?.name || "");
const [showQuizImageOptions, setShowQuizImageOptions] = useState(false);
const [pendingQuizIcon, setPendingQuizIcon] = useState(null);
const [selectedImageFile, setSelectedImageFile] = useState(null);
const [isSavingQuizImage, setIsSavingQuizImage] = useState(false);
const [quizImageSaveError, setQuizImageSaveError] = useState("");
const [topicId, setTopicId] = useState(quiz?.topicId || "");
const [isCreatingTopic, setIsCreatingTopic] = useState(false);
const [newTopicNameDraft, setNewTopicNameDraft] = useState("");
const [newTopicIcon, setNewTopicIcon] = useState(ALL_ICONS[0].url);
const [newTopicImageFile, setNewTopicImageFile] = useState(null);
const [newTopicImagePreview, setNewTopicImagePreview] = useState("");

const handleNewTopicCoverChange = async (event) => {
  const input = event.currentTarget;
  const file = input.files?.[0] || null;

  setNewTopicImageFile(null);
  setNewTopicImagePreview("");

  if (!file) return;

  try {
    const processedImage = await processImageFile(file);
    setNewTopicImageFile(processedImage.file);
    setNewTopicImagePreview(processedImage.preview);
  } catch (error) {
    input.value = "";
    setCardsSaveError(error.message);
  }
};

  useEffect(() => {
    if (authLoading) return;

    if (!currentUser) {
      if (cardsDraftDirtyRef.current) {
        setCardsLoading(false);
        setCardsLoadError("");
        return;
      }
      const existingCards = guestQuiz
        ? (guestQuiz.cardIds || []).map((cardId) => allCards[cardId]).filter(Boolean)
        : [];
      setCards(
        existingCards.length > 0
          ? existingCards
          : [{ id: null, front: "", back: "" }]
      );
      setCardsLoading(false);
      setCardsLoadError("");
      return;
    }

    let active = true;
    setCardsLoading(true);
    setCardsLoadError("");

    const loadAccountCards = async () => {
      try {
        const [quizzesResponse, cardsResponse] = await Promise.all([
          accountApiFetch(`${apiUrl}/api/quizzes`, { credentials: "include" }),
          accountApiFetch(`${apiUrl}/api/quizzes/${quizId}/cards`, {
            credentials: "include",
          }),
        ]);
        const [quizzesData, cardsData] = await Promise.all([
          quizzesResponse.json(),
          cardsResponse.json(),
        ]);

        if (!quizzesResponse.ok) {
          throw new Error(quizzesData.error?.message || "Could not load the quiz.");
        }
        if (!cardsResponse.ok) {
          throw new Error(cardsData.error?.message || "Could not load quiz cards.");
        }
        if (!active) return;

        dispatch(setAccountQuizzes(quizzesData.quizzes));
        const loadedQuiz = quizzesData.quizzes.find((item) => item.id === quizId);
        if (loadedQuiz) {
          setTopicId(loadedQuiz.topic_id);
          setQuizNameDraft(loadedQuiz.name);
        }
        const loadedCards = cardsData.cards.map((card) => ({
          id: card.id,
          front: card.question,
          back: card.answer,
        }));
        setSavedAccountCardIds(loadedCards.map((card) => card.id));
        setCards(
          loadedCards.length > 0
            ? loadedCards
            : [{ id: null, front: "", back: "" }]
        );
      } catch (error) {
        if (active) {
          setCardsLoadError(
            requestErrorMessage(error, "Could not load the quiz cards.")
          );
        }
      } finally {
        if (active) setCardsLoading(false);
      }
    };

    loadAccountCards();
    return () => {
      active = false;
    };
  }, [apiUrl, authLoading, currentUser, dispatch, guestQuiz, allCards, quizId]);

  const updateCard = (index, side, value) => {
    cardsDraftDirtyRef.current = true;
    setCards(
      cards.map((card, cardIndex) =>
        cardIndex === index ? { ...card, [side]: value } : card
      )
    );
  };

  const addCardField = () => {
    cardsDraftDirtyRef.current = true;
    setCards([...cards, { id: null, front: "", back: "" }]);
  };

  const removeCardField = (index) => {
    cardsDraftDirtyRef.current = true;
    setCards(cards.filter((_, cardIndex) => cardIndex !== index));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (currentUser) {
      setCardsSaveError("");
      setIsSavingCards(true);

      try {
        let destinationTopicId = topicId;

        if (isCreatingTopic) {
          const name = newTopicNameDraft.trim();

          if (!name) {
            throw new Error("Enter a name for the new topic.");
          }

          const createTopicResponse = await accountApiFetch(`${apiUrl}/api/topics`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name,
              icon: newTopicIcon,
            }),
          });

          const createTopicData = await createTopicResponse.json();

          if (!createTopicResponse.ok) {
            throw new Error(
              createTopicData.error?.message || "Could not create the topic."
            );
          }

          let savedTopic = createTopicData.topic;

if (newTopicImageFile) {
  const formData = new FormData();
  formData.append("image", newTopicImageFile);

  try {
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
        imageData.error?.message || "The cover image could not be uploaded."
      );
    }

    savedTopic = imageData.topic;
  } catch (error) {
    window.alert(
      `The topic was created with its selected icon, but its cover upload failed: ${requestErrorMessage(
        error,
        "Could not upload the cover image."
      )}`
    );
  }
}

destinationTopicId = savedTopic.id;

          dispatch(
            setAccountTopics([
              ...Object.values(accountTopics),
               savedTopic,
            ])
          );

          setTopicId(destinationTopicId);
          setIsCreatingTopic(false);
          setNewTopicNameDraft("");
          setNewTopicIcon(ALL_ICONS[0].url);
          setNewTopicImageFile(null);
          setNewTopicImagePreview("");
        }

        let updatedAccountQuiz = quiz;
        
        if (destinationTopicId !== quiz.topicId) {
          const topicResponse = await accountApiFetch(
            `${apiUrl}/api/quizzes/${quizId}/topic`,
            {
              method: "PATCH",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ topicId: destinationTopicId }),            }
          );
        
          const topicData = await topicResponse.json();
        
          if (!topicResponse.ok) {
            throw new Error(
              topicData.error?.message || "Could not move the quiz to that topic."
            );
          }
        
          updatedAccountQuiz = {
            ...quiz,
            ...topicData.quiz,
            topicId: topicData.quiz.topic_id,
          };
        }
        
        const savedCardIds = [];
        for (const card of cards) {
          const body = JSON.stringify({
            question: card.front.trim(),
            answer: card.back.trim(),
          });
          const response = await accountApiFetch(
            card.id
              ? `${apiUrl}/api/quizzes/${quizId}/cards/${card.id}`
              : `${apiUrl}/api/quizzes/${quizId}/cards`,
            {
              method: card.id ? "PATCH" : "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body,
            }
          );
          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.error?.message || "Could not save a card.");
          }

          savedCardIds.push((data.card || data).id);
        }

        const currentSavedIds = new Set(cards.map((card) => card.id).filter(Boolean));
        for (const cardId of savedAccountCardIds) {
          if (currentSavedIds.has(cardId)) continue;

          const response = await accountApiFetch(
            `${apiUrl}/api/quizzes/${quizId}/cards/${cardId}`,
            { method: "DELETE", credentials: "include" }
          );
          if (!response.ok) {
            const data = await response.json();
            throw new Error(data.error?.message || "Could not delete a card.");
          }
        }

        dispatch(
          setAccountQuizzes(
            Object.values(accountQuizzes).map((item) =>
              item.id === quizId
            ? { ...updatedAccountQuiz, card_count: savedCardIds.length }
            : item            )
          )
        );
        showSaveNotice("Quiz changes saved to your account.");
        navigate(ROUTES.quizRoute(quizId));
      } catch (error) {
        setCardsSaveError(requestErrorMessage(error, "Could not save the quiz changes."));
      } finally {
        setIsSavingCards(false);
      }

      return;
    }

    let destinationTopicId = topicId;

if (isCreatingTopic) {
  const newTopicName = newTopicNameDraft.trim();
  if (!newTopicName) return;

  destinationTopicId = uuidv4();

  dispatch(
    addTopic({
      id: destinationTopicId,
      name: newTopicName,
      icon: newTopicImagePreview || newTopicIcon,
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
    showSaveNotice("Quiz changes saved on this device.");
    navigate(ROUTES.quizRoute(quizId));
  };

  const handleDeleteQuiz = async () => {
    const confirmed = window.confirm(
      `Delete "${quiz.name}" and all its cards? This cannot be undone.`
    );
  
    if (!confirmed) return;
  
    if (currentUser) {
      setCardsSaveError("");
  
      try {
        const response = await accountApiFetch(`${apiUrl}/api/quizzes/${quizId}`, {
          method: "DELETE",
          credentials: "include",
        });
  
        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error?.message || "Could not delete the quiz.");
        }
  
        dispatch(
          setAccountQuizzes(
            Object.values(accountQuizzes).filter((item) => item.id !== quizId)
          )
        );
  
        if (quiz.topicId) {
          navigate(ROUTES.topicRoute(quiz.topicId));
        } else {
          navigate(ROUTES.quizzesRoute());
        }
      } catch (error) {
        setCardsSaveError(requestErrorMessage(error, "Could not delete the quiz."));
      }
  
      return;
    }
  
    quiz.cardIds.forEach((cardId) => dispatch(deleteCard(cardId)));
    dispatch(deleteQuiz(quizId));
  
    if (quiz.topicId) {
      dispatch(removeQuizId({ topicId: quiz.topicId, quizId }));
      navigate(ROUTES.topicRoute(quiz.topicId));
    } else {
      navigate(ROUTES.quizzesRoute());
    }
  };

  const handleSaveQuizName = async () => {
    const name = quizNameDraft.trim();
    if (!name) return;
  
    if (!currentUser) {
      dispatch(updateQuizName({ quizId, name }));
      setQuizNameDraft(name);
      setIsEditingQuizName(false);
      showSaveNotice("Quiz name saved on this device.");
      return;
    }
  
    setCardsSaveError("");
  
    try {
      const response = await accountApiFetch(`${apiUrl}/api/quizzes/${quizId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
  
      const data = await response.json();
  
      if (!response.ok) {
        throw new Error(data.error?.message || "Could not rename the quiz.");
      }
  
      dispatch(
        setAccountQuizzes(
          Object.values(accountQuizzes).map((item) =>
            item.id === quizId ? { ...item, ...data.quiz } : item
          )
        )
      );
  
      setQuizNameDraft(name);
      setIsEditingQuizName(false);
      showSaveNotice("Quiz name saved to your account.");
    } catch (error) {
      setCardsSaveError(requestErrorMessage(error, "Could not rename the quiz."));
    }
  };
  const handleQuizImageUpload = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
  
    if (!file) return;
  
    try {
      const processedImage = await processImageFile(file);
      setPendingQuizIcon(processedImage.preview);
      setSelectedImageFile(processedImage.file);
    } catch (error) {
      window.alert(error.message);
      input.value = "";
    }
  };
  
  const handleSaveQuizImage = async () => {
    if (!pendingQuizIcon) return;
  
    if (!currentUser) {
      dispatch(updateQuizIcon({ quizId, icon: pendingQuizIcon }));
      setPendingQuizIcon(null);
      setSelectedImageFile(null);
      setShowQuizImageOptions(false);
      showSaveNotice("Quiz image saved on this device.");
      return;
    }
  
    setIsSavingQuizImage(true);
    setQuizImageSaveError("");
  
    try {
      let response;
  
      if (selectedImageFile) {
        const formData = new FormData();
        formData.append("image", selectedImageFile);
  
        response = await accountApiFetch(`${apiUrl}/api/quizzes/${quizId}/image`, {
          method: "POST",
          credentials: "include",
          body: formData,
        });
      } else {
        response = await accountApiFetch(`${apiUrl}/api/quizzes/${quizId}/icon`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ icon: pendingQuizIcon }),
        });
      }
  
      const data = await response.json();
  
      if (!response.ok) {
        throw new Error(data.error?.message || "Could not save the quiz image.");
      }
  
      const updatedQuizzes = Object.values(accountQuizzes).map((item) =>
        item.id === quizId ? { ...item, ...data.quiz } : item
      );
      dispatch(setAccountQuizzes(updatedQuizzes));
  
      setPendingQuizIcon(null);
      setSelectedImageFile(null);
      setShowQuizImageOptions(false);
      showSaveNotice("Quiz image saved to your account.");

    } catch (error) {
      setQuizImageSaveError(requestErrorMessage(error, "Could not save the quiz image."));
    } finally {
      setIsSavingQuizImage(false);
    }
  };

  if (authLoading || (currentUser && cardsLoading)) {
    return <p>Loading quiz cards...</p>;
  }

  if (currentUser && cardsLoadError) {
    return (
      <section className="add-cards-page">
        <p role="alert">{cardsLoadError}</p>
        <Link className="back-link" to={ROUTES.quizRoute(quizId)}>
          Back to quiz
        </Link>
      </section>
    );
  }

  if (!quiz) {
    return <Navigate to={ROUTES.quizzesRoute()} replace />;
  }

  const quizImageSrc = quiz.image_key
  ? `${apiUrl}/api/quizzes/${quiz.id}/image?v=${encodeURIComponent(quiz.image_key)}`
  : quiz.icon || ALL_ICONS[0].url;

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
  crossOrigin={quiz.image_key ? "use-credentials" : undefined}
  src={quizImageSrc}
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
          onClick={() => {
            setPendingQuizIcon(icon.url);
            setSelectedImageFile(null);
          }}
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
        {quizImageSaveError && <p role="alert">{quizImageSaveError}</p>}
        <button
          type="button"
          onClick={handleSaveQuizImage}
          disabled={isSavingQuizImage}
        >
          {isSavingQuizImage ? "Saving..." : "Save image"}
        </button>
        <button
          type="button"
          onClick={() => {
            setPendingQuizIcon(null);
            setShowQuizImageOptions(false);
            setSelectedImageFile(null);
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
      {cardsLoadError && <p role="alert">{cardsLoadError}</p>}
      {cardsSaveError && <p role="alert">{cardsSaveError}</p>}
      {isCreatingTopic ? (
        <>
          <input
            id="new-topic-name"
            aria-label="New topic name"
            value={newTopicNameDraft}
            onChange={(event) =>
              setNewTopicNameDraft(event.currentTarget.value)
            }
            placeholder="New topic name"
            required
            autoFocus
          />
          <StyledSelect
          id="new-topic-icon"
          label="Choose a topic icon"
          value={newTopicIcon}
          options={ALL_ICONS.map(({ name, url }) => ({
            value: url,
            label: name,
          }))}
          onChange={(iconUrl) => {
            setNewTopicIcon(iconUrl);
            setNewTopicImageFile(null);
            setNewTopicImagePreview("");
          }}
        />

            <label htmlFor="new-topic-cover">Or upload a topic cover</label>
            <input
              id="new-topic-cover"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleNewTopicCoverChange}
            />

            {newTopicImagePreview && (
              <div>
                <p>Cover preview</p>
                <img
                  className="topic-icon"
                  src={newTopicImagePreview}
                  alt="Preview of the new topic cover"
                />
              </div>
            )}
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
          <StyledSelect
          id="quiz-topic"
          label="Topic"
          value={topicId}
          options={topicOptions}
          onChange={setTopicId}
          placeholder="Select a topic"
        />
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

          <button type="submit" disabled={isSavingCards || (currentUser && Boolean(cardsLoadError))}>
            {isSavingCards ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </section>
  );
}
