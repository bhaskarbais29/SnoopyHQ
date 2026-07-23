// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyATiqkVgWYWKp73IZ6BQO0QW7ABoR6OP8g",
  authDomain: "snoopyhq29.firebaseapp.com",
  projectId: "snoopyhq29",
  storageBucket: "snoopyhq29.firebasestorage.app",
  messagingSenderId: "134381251955",
  appId: "1:134381251955:web:6b19aa86b15b69d3472906",
  measurementId: "G-FDWG3D0BWY"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
