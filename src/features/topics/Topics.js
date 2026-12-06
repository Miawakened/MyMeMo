import React, { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { setAccountQuizzes } from "../quizzes/quizzesSlice";
import ROUTES from "../../app/routes";
import { ALL_ICONS } from "../../data/icons";
import { requestErrorMessage } from "../../utils/requestErrorMessage";
import { accountApiFetch } from "../../utils/accountApiFetch";
import {
  selectTopics,
  selectAccountTopics,
  setAccountTopics,
} from "./topicsSlice";

export default function Topics() {
  const { currentUser, authLoading, apiUrl } = useOutletContext();
  const dispatch = useDispatch();

  const guestTopics = useSelector(selectTopics);
  const accountTopics = useSelector(selectAccountTopics);

  const [searchTerm, setSearchTerm] = useState("");
  const [accountLoadError, setAccountLoadError] = useState("");
  const [accountQuizCounts, setAccountQuizCounts] = useState({});

  useEffect(() => {
    if (authLoading || !currentUser) return;

    let active = true;

    async function loadAccountTopics() {
      try {
        const [topicsResponse, quizzesResponse] = await Promise.all([
          accountApiFetch(`${apiUrl}/api/topics`, { credentials: "include" }),
          accountApiFetch(`${apiUrl}/api/quizzes`, { credentials: "include" }),
        ]);
    
        const [topicsData, quizzesData] = await Promise.all([
          topicsResponse.json(),
          quizzesResponse.json(),
        ]);
    
        if (!topicsResponse.ok) {
          throw new Error(
            topicsData.error?.message || "Could not load your topics."
          );
        }
    
        if (!quizzesResponse.ok) {
          throw new Error(
            quizzesData.error?.message || "Could not load your quizzes."
          );
        }
    
        if (active) {
          dispatch(setAccountTopics(topicsData.topics));
          dispatch(setAccountQuizzes(quizzesData.quizzes));
    
          const counts = {};
          quizzesData.quizzes.forEach((quiz) => {
            counts[quiz.topic_id] = (counts[quiz.topic_id] || 0) + 1;
          });
    
          setAccountQuizCounts(counts);
          setAccountLoadError("");
        }
      } catch (error) {
        if (active) {
          setAccountLoadError(
            requestErrorMessage(error, "Could not load your topics and quizzes.")
          );
        }
      }
    }

    loadAccountTopics();

    return () => {
      active = false;
    };
  }, [apiUrl, authLoading, currentUser, dispatch]);

  if (authLoading) {
    return (
      <section className="center topics-page">
        <p role="status">Checking your sign-in status...</p>
      </section>
    );
  }

  const topics = currentUser ? accountTopics : guestTopics;

  const filteredTopics = Object.values(topics).filter((topic) =>
    topic.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  return (
    <section className="center topics-page">
      {accountLoadError && <p role="alert">{accountLoadError}</p>}

      <div className="topics-heading-row">
        <div>
          <h1>My Topics</h1>
          <p className="topics-subtitle">Organize your quizzes by topics.</p>
        </div>

        <div className="topic-search">
          <input
            className="topic-search-input"
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.currentTarget.value)}
            placeholder="Search topics..."
            aria-label="Search topics"
          />
          {!searchTerm && (
            <span className="topic-search-icon" aria-hidden="true">
              ⌕
            </span>
          )}
        </div>
      </div>

      <ul className="topics-list">
        {filteredTopics.map((topic) => {
          const imageSrc = topic.image_key
          ? `${apiUrl}/api/topics/${topic.id}/image?v=${encodeURIComponent(topic.image_key)}`
          : topic.icon || ALL_ICONS[0].url;

          return (
            <li className="topic" key={topic.id}>
              <Link to={ROUTES.topicRoute(topic.id)} className="topic-link">
                <div className="topic-container">
                  <img
                    crossOrigin={
                      topic.image_key ? "use-credentials" : undefined
                    }
                    className={
                      topic.image_key || imageSrc.startsWith("data:image/")
                        ? "topic-image-custom"
                        : "topic-image-default"
                    }
                    src={imageSrc}
                    alt=""
                  />

                  <div className="text-content">
                    <h2>{topic.name}</h2>
                    <p>
                      {currentUser
                        ? accountQuizCounts[topic.id] || 0
                        : topic.quizIds.length}{" "}
                      Quizzes
                    </p>
                    <span className="topic-arrow" aria-hidden="true">
                      ›
                    </span>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}

        <li className="topic create-topic-tile">
          <Link to={ROUTES.newTopicRoute()} className="create-topic-link">
            <span className="create-topic-plus" aria-hidden="true">
              +
            </span>
            <span>Create a new topic</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}