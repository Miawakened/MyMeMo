import React from "react";
import {
  Route,
  BrowserRouter,
  Routes
} from "react-router-dom";
import NewQuizForm from "../components/NewQuizForm";
import NewTopicForm from "../components/NewTopicForm";
import Topics from "../features/topics/Topics";
import Topic from "../features/topics/Topic";
import Quiz from "../features/quizzes/Quiz";
import Quizzes from "../features/quizzes/Quizzes";
import AppLayout from "./AppLayout";
import VerifyEmail from "../components/VerifyEmail";
import ConfirmEmailChange from "../components/ConfirmEmailChange";
import AddCardsToQuizForm from "../components/AddCardsToQuizForm";
import Signup from "../components/Signup";
import SignIn from "../components/SignIn";
import ResetPassword from "../components/ResetPassword";
import RequestPasswordReset from "../components/RequestPasswordReset";
import MySpace from "../components/MySpace";
import TermsOfUse from "../components/TermsOfUse";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
      <Route path="/" element={<AppLayout/>}>
    <Route path="topics" element={<Topics/>}/>
    <Route path="topics/new" element={<NewTopicForm/>}/>
    <Route path="topics/:topicId" element={<Topic/>}/>
    <Route path="quizzes" element={<Quizzes/>}/>
    <Route path="quizzes/new" element={<NewQuizForm/>}/>
    <Route path="quizzes/:quizId" element={<Quiz/>}/>
    <Route path="quizzes/:quizId/add-cards" element={<AddCardsToQuizForm />}/>
    <Route path="sign-up" element={<Signup />} />
    <Route path="verify-email" element={<VerifyEmail />} />
    <Route path="sign-in" element={<SignIn />} />
    <Route path="forgot-password" element={<RequestPasswordReset />} />
    <Route path="reset-password" element={<ResetPassword />} />
    <Route path="my-space" element={<MySpace />} />
    <Route path="terms-of-use" element={<TermsOfUse />} />
    <Route path="change-email" element={<ConfirmEmailChange />} />
    
  </Route>
      </Routes>
    </BrowserRouter>
  )
}
