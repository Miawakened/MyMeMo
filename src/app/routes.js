const ROUTES = {
    newQuizRoute: () => "/quizzes/new",
    quizRoute: (id) => `/quizzes/${id}`,
    addCardsRoute: (quizId) => `/quizzes/${quizId}/add-cards`,
    quizzesRoute: () => "/quizzes",
    newTopicRoute: () => "/topics/new",
    topicRoute: (id) => `/topics/${id}`,
    topicsRoute: () => "/topics",
  };
  
  export default ROUTES;
  