import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useOutletContext } from "react-router-dom";
import { v4 as uuidv4 } from "uuid";
import ROUTES from "../app/routes";
import { ALL_ICONS } from "../data/icons";
import {
  addTopic,
  selectAccountTopics,
  setAccountTopics,
} from "../features/topics/topicsSlice";
import { processImageFile } from "../utils/imageUpload";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { accountApiFetch } from "../utils/accountApiFetch";
import StyledSelect from "./StyledSelect";

export default function NewTopicForm() {
  const dispatch = useDispatch();
  const { currentUser, authLoading, apiUrl, showSaveNotice } = useOutletContext();
  const accountTopics = useSelector(selectAccountTopics);
  const [imageFile, setImageFile] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const [customImage, setCustomImage] = useState("");
  const navigate = useNavigate()

  const handleImageChange = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0] || null;
  
    setImageFile(null);
    setCustomImage("");
  
    if (!file) return;
  
    try {
      const processedImage = await processImageFile(file);
      setImageFile(processedImage.file);
      setCustomImage(processedImage.preview);
      setIcon("");
    } catch (error) {
      window.alert(error.message);
      input.value = "";
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (authLoading) {
      setSaveError("Please wait while we check your sign-in status.");
      return;
    }
  
    const topicImage = customImage || icon;
  
    if (!name.trim() || !topicImage) {
      setSaveError("Enter a topic name and choose an icon or image.");
      return;
    }
  
    setSaveError("");
  
    if (currentUser) {
      setIsSaving(true);
  
      try {
        const response = await accountApiFetch(`${apiUrl}/api/topics`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: name.trim(),
            icon: icon || ALL_ICONS[0].url,
          }),
        });
  
        const data = await response.json();
  
        if (!response.ok) {
          throw new Error(data.error?.message || "Could not save the topic.");
        }
  
        let savedTopic = data.topic;
        let imageWarning = "";
  
        if (imageFile) {
          const formData = new FormData();
          formData.append("image", imageFile);
  
          const imageResponse = await accountApiFetch(
            `${apiUrl}/api/topics/${savedTopic.id}/image`,
            {
              method: "POST",
              credentials: "include",
              body: formData,
            }
          );
  
          const imageData = await imageResponse.json();
  
          if (imageResponse.ok) {
            savedTopic = imageData.topic;
          } else {
            imageWarning = requestErrorMessage(
              new Error(
                imageData.error?.message ||
                  "The topic was saved, but its image upload failed."
              ),
              "The topic was saved, but its image upload failed."
            );
          }
        }
  
        const updatedTopics = [
          ...Object.values(accountTopics).filter(
            (topic) => topic.id !== savedTopic.id
          ),
          savedTopic,
        ];
  
        dispatch(setAccountTopics(updatedTopics));
  
        if (imageWarning) {
          window.alert(imageWarning);
        }

        showSaveNotice("Topic saved to your account.");
        navigate(ROUTES.topicsRoute());
      } catch (error) {
        setSaveError(requestErrorMessage(error, "Could not save the topic."));
      } finally {
        setIsSaving(false);
      }
  
      return;
    }
  
    dispatch(
      addTopic({
        id: uuidv4(),
        name: name.trim(),
        icon: topicImage,
      })
    );
    showSaveNotice("Topic saved on this device.");
    navigate(ROUTES.topicsRoute());
  };

  if (authLoading) {
    return (
      <section>
        <p role="status">Checking your sign-in status...</p>
      </section>
    );
  }

  return (
    <section>
      <form onSubmit={handleSubmit}>
        <h1 className="center">Create a new topic</h1>
        <div className="form-section">
        <label htmlFor="topic-name">Topic name</label>
          <input
            id="topic-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}

          />
          <StyledSelect
          id="topic-icon"
          label="Choose a topic icon"
          value={icon}
          options={ALL_ICONS.map(({ name, url }) => ({
            value: url,
            label: name,
          }))}
          placeholder="Choose an icon"
          onChange={(iconUrl) => {
            setIcon(iconUrl);
            setCustomImage("");
            setImageFile(null);
          }}
        />

          <label htmlFor="topic-image">Or upload your own topic cover</label>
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
        {saveError && <p role="alert">{saveError}</p>}
        <button
          className="add-topic-submit"
          type="submit"
          disabled={isSaving}
        >
          {isSaving ? "Saving..." : "Add Topic"}
        </button>
      </form>
    </section>
  );
}
