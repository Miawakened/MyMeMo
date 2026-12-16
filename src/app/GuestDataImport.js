
import React, { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { accountSessionVersion, assertAccountSession } from "../utils/accountApiFetch";
import {
  selectTopics,
  setAccountTopics,
  clearGuestTopics,
} from "../features/topics/topicsSlice";
import {
  selectQuizzes,
  setAccountQuizzes,
  clearGuestQuizzes,
} from "../features/quizzes/quizzesSlice";
import {
  selectCards,
  clearGuestCards,
} from "../features/cards/cardsSlice";
import {
  clearGuestImportSnapshot,
  getOrCreateGuestImportSnapshot,
  sendGuestImportSnapshot,
} from "../utils/guestDataImport";

export default function GuestDataImport({ currentUser, authLoading, apiUrl }) {
  const dispatch = useDispatch();
  const guestTopics = useSelector(selectTopics);
  const guestQuizzes = useSelector(selectQuizzes);
  const guestCards = useSelector(selectCards);

  const [retryCount, setRetryCount] = useState(0);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const importTaskRef = useRef(null);

  const hasGuestData =
    Object.keys(guestTopics).length > 0 ||
    Object.keys(guestQuizzes).length > 0 ||
    Object.keys(guestCards).length > 0;

    useEffect(() => {
      if (authLoading || !currentUser || !hasGuestData) {
        return;
      }
    
      let active = true;
      const version = accountSessionVersion();
    
      async function importGuestData() {
        setStatus("loading");
        setError("");
    
        try {
          if (importTaskRef.current?.userId !== currentUser.id ||
              importTaskRef.current?.version !== version) {
            const promise = (async () => {
              const snapshot = await getOrCreateGuestImportSnapshot({
                topics: guestTopics,
                quizzes: guestQuizzes,
                cards: guestCards,
              });
    
              assertAccountSession(version);
              return sendGuestImportSnapshot(apiUrl, snapshot);
            })();
            importTaskRef.current = { userId: currentUser.id, version, promise };
          }
    
          const accountData = await importTaskRef.current.promise;
    
          if (!active) {
            return;
          }
    
          await clearGuestImportSnapshot();
          assertAccountSession(version);
    
          dispatch(setAccountTopics(accountData.topics));
          dispatch(setAccountQuizzes(accountData.quizzes));
          dispatch(clearGuestTopics());
          dispatch(clearGuestQuizzes());
          dispatch(clearGuestCards());
    
          setStatus("success");
        } catch (importError) {
          if (active) {
            importTaskRef.current = null;
            setError(
              requestErrorMessage(importError, "Could not import your guest data.")
            );
            setStatus("error");
          }
        }
      }
    
      importGuestData();
    
      return () => {
        active = false;
      };
    }, [
      apiUrl,
      authLoading,
      currentUser,
      dispatch,
      guestTopics,
      guestQuizzes,
      guestCards,
      hasGuestData,
      retryCount,
    ]);

  if (status === "loading") {
    return <p role="status">Saving your guest topics, quizzes, and cards…</p>;
  }

  if (status === "error") {
    return (
      <div role="alert">
        <p>Your guest data is still on this device. {error}</p>
        <button type="button" onClick={() => setRetryCount((count) => count + 1)}>
          Retry import
        </button>
      </div>
    );
  }

  if (status === "success") {
    return <p role="status">Your guest data was saved to your account.</p>;
  }

  return null;
}
