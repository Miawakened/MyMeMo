import React, { useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { v4 as uuidv4 } from "uuid";
import ROUTES from "../app/routes";
import { addQuiz } from "../features/quizzes/quizzesSlice";
import { addQuizId, addTopic, selectTopics } from "../features/topics/topicsSlice";
import { addCard } from "../features/cards/cardsSlice";
import { ALL_ICONS } from "../data/icons";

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
  const navigate = useNavigate();
  const topics = useSelector(selectTopics);
  const dispatch = useDispatch();

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name.trim().length === 0) {
      return;
    }

    const selectedQuizImage = quizImage || quizIcon;
    if (!selectedQuizImage) {
      setQuizImageError("Choose a gallery icon or upload an image for this quiz.");
      return;
    }

    const cardIds = [];

    cards.forEach((card) => {
      const cardId = uuidv4();
    
      dispatch(
        addCard({
          id: cardId,
          front: card.front,
          back: card.back,
        })
      );
    
      cardIds.push(cardId);
    });
    // create the new quiz here

    const quizId = uuidv4();

    dispatch(addQuiz({ id: quizId, name, topicId, cardIds, icon: selectedQuizImage }));
    dispatch(addQuizId({ id: quizId, topicId }));
    navigate(ROUTES.quizzesRoute())
  };

    const handleNewTopicImageChange = (event) => {
    const file = event.currentTarget.files[0];
  
    if (!file) {
      return;
    }
  
    const reader = new FileReader();
  
    reader.onload = () => {
      setNewTopicImage(reader.result);
      setNewTopicIcon("");
    };
  
    reader.readAsDataURL(file);
  };

  const handleQuizImageChange = (event) => {
    const file = event.currentTarget.files?.[0];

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

  const handleCreateTopic = (e) => {
    e.preventDefault();

    const topicImage = newTopicImage || newTopicIcon;

    if (newTopicName.trim() === "" || topicImage === "") {
      return;
    }

    const id = uuidv4();

    dispatch(
      addTopic({
        id,
        name: newTopicName.trim(),
        icon: topicImage,
      })
    );

    setTopicId(id);
    setNewTopicName("");
    setNewTopicIcon("");
    setShowTopicForm(false);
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
        <input
          id="quiz-name"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          placeholder="Quiz Title"
        />
        <select
          id="quiz-topic"
          value={topicId}
          onChange={(e) => setTopicId(e.currentTarget.value)}
          required
          placeholder="Topic"
          disabled={Boolean(presetTopicId)}
        >
          <option value="">Topic</option>
          {Object.values(topics).map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.name}
            </option>
          ))}
        </select>

        <label htmlFor="quiz-icon">Choose an image for this quiz</label>
        <select
          id="quiz-icon"
          value={quizIcon}
          onChange={(event) => {
            setQuizIcon(event.currentTarget.value);
            setQuizImage("");
            setQuizImageError("");
            if (quizImageInputRef.current) {
              quizImageInputRef.current.value = "";
            }
          }}
        >
          <option value="">Choose an icon</option>
          {ALL_ICONS.map((icon) => (
            <option key={icon.name} value={icon.url}>
              {icon.name}
            </option>
          ))}
        </select>

        <label htmlFor="quiz-image">Or upload your own quiz image</label>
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

        {!presetTopicId && (
          <>
            <button
              type="button"
              onClick={() => setShowTopicForm(!showTopicForm)}
            >
              {showTopicForm ? "Cancel new topic" : "Create a new topic"}
            </button>

            {showTopicForm && (
              <div>
                <input
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.currentTarget.value)}
                  placeholder="New topic name"
                />

                <select
                  value={newTopicIcon}
                  onChange={(e) => {
                    setNewTopicIcon(e.currentTarget.value);
                    setNewTopicImage("");
                  }}
                >
                  <option value="">Choose an icon</option>
                  {ALL_ICONS.map((icon) => (
                    <option key={icon.name} value={icon.url}>
                      {icon.name}
                    </option>
                  ))}
                </select>
                <label htmlFor="new-topic-image">Or upload an image</label>
                <input
                  id="new-topic-image"
                  type="file"
                  accept="image/*"
                  onChange={handleNewTopicImageChange}
                />

                <button type="button" onClick={handleCreateTopic}>
                  Save topic
                </button>
              </div>
            )}
          </>
        )}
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
            value={card.front}
            onChange={(e) =>
              updateCardState(index, "front", e.currentTarget.value)
            }
            placeholder="e.g. What is JSX?"
          />
        </label>

        <label>
          <span>Answer</span>
          <input
            value={card.back}
            onChange={(e) =>
              updateCardState(index, "back", e.currentTarget.value)
            }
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
          <button onClick={addCardInputs}>Add a Card</button>
          <button type="submit">Create Quiz</button>
        </div>
      </form>
    </section>
  );
}
