import { auth } from './auth.js';
import { signOut } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-auth.js";

document.getElementById("logout").addEventListener("click", () => {
    signOut(auth).then(() => {
        window.location.href = "signin.html";
    }).catch((error) => {
        alert(error.message);
    });
});
