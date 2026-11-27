import React, { useState } from "react";
import { Link } from "react-router-dom";
import ROUTES from "../../app/routes";
import { useSelector } from "react-redux";
import { selectTopics } from "./topicsSlice";

export default function Topics() {
  const topics = useSelector(selectTopics);
  const [searchTerm, setSearchTerm] = useState("");

const filteredTopics = Object.values(topics).filter((topic) =>
  topic.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
); 

  return (
    <section className="center topics-page">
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
            <span className="topic-search-icon" aria-hidden="true">⌕</span>
          )}
        </div>
      </div>
      <ul className="topics-list">
        {filteredTopics.map((topic) => (
          <li className="topic" key={topic.id}>
          <Link to={ROUTES.topicRoute(topic.id)} className="topic-link">
           <div className="topic-container">
           <img
              className={
                topic.icon.startsWith("data:image/")
                  ? "topic-image-custom"
                  : "topic-image-default"
              }
              src={topic.icon}
              alt=""
            />
             <div className="text-content">
               <h2>{topic.name}</h2>
               <p>{topic.quizIds.length} Quizzes</p>
               <span className="topic-arrow" aria-hidden="true">›</span>
             </div>
           </div>
         </Link>
          </li>
        ))}
          <li className="topic create-topic-tile">
          <Link to={ROUTES.newTopicRoute()} className="create-topic-link">
            <span className="create-topic-plus" aria-hidden="true">+</span>
            <span>Create a new topic</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
