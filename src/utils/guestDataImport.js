
import localForage from "localforage";
import { v4 as uuidv4 } from "uuid";
import { ALL_ICONS } from "../data/icons";
import { accountApiFetch, accountSessionVersion, assertAccountSession } from "./accountApiFetch";

const pendingImportKey = "mymemo:pending-guest-import";

function accountIcon(icon) {
  if (typeof icon === "string" && /^https:\/\//i.test(icon)) {
    return icon;
  }

  return ALL_ICONS[0].url;
}

export async function getOrCreateGuestImportSnapshot({
  topics = {},
  quizzes = {},
  cards = {},
}) {
  const existingSnapshot = await localForage.getItem(pendingImportKey);

  if (existingSnapshot) {
    return existingSnapshot;
  }

  const guestTopics = Object.values(topics);
  const guestQuizzes = Object.values(quizzes);
  const topicIds = new Set(guestTopics.map((topic) => topic.id));
  const quizIds = new Set(guestQuizzes.map((quiz) => quiz.id));
  const images = [];

  const importTopics = guestTopics.map((topic) => {
    if (typeof topic.icon === "string" && topic.icon.startsWith("data:image/")) {
      images.push({
        type: "topic",
        id: topic.id,
        dataUrl: topic.icon,
      });
    }

    return {
      id: topic.id,
      name: topic.name,
      icon: accountIcon(topic.icon),
    };
  });

  const importQuizzes = guestQuizzes.map((quiz) => {
    if (!topicIds.has(quiz.topicId)) {
      throw new Error(
        `Quiz "${quiz.name}" has no matching guest topic. Fix its topic before importing.`
      );
    }

    if (typeof quiz.icon === "string" && quiz.icon.startsWith("data:image/")) {
      images.push({
        type: "quiz",
        id: quiz.id,
        dataUrl: quiz.icon,
      });
    }

    return {
      id: quiz.id,
      name: quiz.name,
      topicId: quiz.topicId,
      icon: accountIcon(quiz.icon),
    };
  });

  const importCards = [];

  for (const quiz of guestQuizzes) {
    const cardIds = Array.isArray(quiz.cardIds) ? quiz.cardIds : [];

    cardIds.forEach((cardId, index) => {
      const card = cards[cardId];

      if (!card) {
        throw new Error(
          `Quiz "${quiz.name}" refers to a missing card. Fix the guest quiz before importing.`
        );
      }

      importCards.push({
        id: card.id || cardId,
        quizId: quiz.id,
        question: card.front,
        answer: card.back,
        position: index + 1,
      });
    });
  }

  for (const card of Object.values(cards)) {
    const usedByGuestQuiz = guestQuizzes.some((quiz) =>
      Array.isArray(quiz.cardIds) && quiz.cardIds.includes(card.id)
    );

    if (usedByGuestQuiz && !quizIds.size) {
      throw new Error("A guest card has no quiz to import into.");
    }
  }

  const snapshot = {
    payload: {
      importId: uuidv4(),
      topics: importTopics,
      quizzes: importQuizzes,
      cards: importCards,
    },
    images,
  };

  await localForage.setItem(pendingImportKey, snapshot);
  return snapshot;
}

export async function clearGuestImportSnapshot() {
  await localForage.removeItem(pendingImportKey);
}

async function readImportResponse(response, fallbackMessage) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error?.message || fallbackMessage);
  }

  return data;
}

export async function sendGuestImportSnapshot(apiUrl, snapshot) {
  const version = accountSessionVersion();
  const importResponse = await accountApiFetch(
    `${apiUrl}/api/auth/import-guest-data`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(snapshot.payload),
    }
  );

  await readImportResponse(importResponse, "Could not import your guest data.");

  for (const image of snapshot.images) {
    const imageBlob = await fetch(image.dataUrl).then((response) =>
      response.blob()
    );
    assertAccountSession(version);

    const extensionByType = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };
    const extension = extensionByType[imageBlob.type];

    if (!extension) {
      throw new Error(
        `The custom image for ${image.type} "${image.id}" is not JPEG, PNG, or WebP.`
      );
    }

    const formData = new FormData();
    formData.append(
      "image",
      imageBlob,
      `guest-image.${extension}`
    );

    const imageUrl =
      image.type === "topic"
        ? `${apiUrl}/api/topics/${image.id}/image`
        : `${apiUrl}/api/quizzes/${image.id}/image`;

    const imageResponse = await accountApiFetch(imageUrl, {
      method: "POST",
      credentials: "include",
      body: formData,
    });

    await readImportResponse(
      imageResponse,
      `Could not upload the custom image for ${image.type} "${image.id}".`
    );
  }

  assertAccountSession(version);
  const [topicsResponse, quizzesResponse] = await Promise.all([
    accountApiFetch(`${apiUrl}/api/topics`, { credentials: "include" }),
    accountApiFetch(`${apiUrl}/api/quizzes`, { credentials: "include" }),
  ]);

  const [topicsData, quizzesData] = await Promise.all([
    readImportResponse(topicsResponse, "Could not reload your topics."),
    readImportResponse(quizzesResponse, "Could not reload your quizzes."),
  ]);

  return {
    topics: topicsData.topics,
    quizzes: quizzesData.quizzes,
  };
}
