const firebaseConfig = {
  apiKey: "AIzaSyATiqkVgWYWKp73IZ6BQO0QW7ABoR6OP8g",
  authDomain: "snoopyhq29.firebaseapp.com",
  projectId: "snoopyhq29",
  storageBucket: "snoopyhq29.firebasestorage.app",
  messagingSenderId: "134381251955",
  appId: "1:134381251955:web:6b19aa86b15b69d3472906"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
