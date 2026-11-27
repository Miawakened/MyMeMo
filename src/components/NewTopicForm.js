import React, { useState } from "react";
import { useDispatch } from "react-redux";
import {useNavigate } from "react-router-dom";
import { v4 as uuidv4 } from "uuid";
import ROUTES from "../app/routes";
import { ALL_ICONS } from "../data/icons";
import { addTopic } from "../features/topics/topicsSlice";
import { processImageFile } from "../utils/imageUpload";

export default function NewTopicForm() {
  const dispatch = useDispatch();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [customImage, setCustomImage] = useState("");
  const navigate = useNavigate()

  const handleImageChange = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
  
    if (!file) return;
  
    try {
      const processedImage = await processImageFile(file);
      setCustomImage(processedImage);
      setIcon("");
    } catch (error) {
      window.alert(error.message);
      input.value = "";
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
  
    const topicImage = customImage || icon;
  
    if (name.trim() === "" || topicImage === "") {
      return;
    }
  
    dispatch(
      addTopic({
        id: uuidv4(),
        name: name.trim(),
        icon: topicImage,
      })
    );
  
    navigate(ROUTES.topicsRoute());
  };

  return (
    <section>
      <form onSubmit={handleSubmit}>
        <h1 className="center">Create a new topic</h1>
        <div className="form-section">
          <input
            id="topic-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            placeholder="Topic Name"
          />
          <select
            value={icon}
            onChange={(e) => {
              setIcon(e.currentTarget.value);
              setCustomImage("");
            }}
          >
            <option value="" disabled>
              Choose an icon
            </option>
            {ALL_ICONS.map(({ name, url }) => (
              <option key={url} value={url}>
                {name}
              </option>
            ))}
          </select>

          <label htmlFor="topic-image">Or upload an image</label>
              <input
                id="topic-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageChange}
              />

              {customImage && (
                <img
                  className="topic-icon"
                  src={customImage}
                  alt="Selected topic"
                />
              )}
        </div>
        <button className="add-topic-submit" type="submit">
          Add Topic
        </button>
      </form>
    </section>
  );
}
