import { auth } from './auth.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-auth.js";

onAuthStateChanged(auth, (user) => {
    if (!user) {
        alert("You must be signed in to view this page.");
        window.location.href = "signin.html";
    }
});
