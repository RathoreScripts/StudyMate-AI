import { auth, db } from './auth.js';
import { collection, addDoc, query, where, getDocs, deleteDoc, doc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-firestore.js";

document.addEventListener('DOMContentLoaded', function() {
    const noteForm = document.getElementById('noteForm');
    const noteContent = document.getElementById('noteContent');
    const notesList = document.getElementById('notesList');

    // Load existing notes
    loadNotes();

    // Handle note submission
    noteForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        if (!auth.currentUser) {
            alert('Please sign in to save notes');
            return;
        }

        const content = noteContent.value.trim();
        if (!content) return;

        try {
            // Save note to Firestore
            await addDoc(collection(db, 'notes'), {
                userId: auth.currentUser.uid,
                content: content,
                timestamp: serverTimestamp()
            });

            // Clear form
            noteContent.value = '';
            
            // Reload notes
            loadNotes();
        } catch (error) {
            console.error('Error saving note:', error);
            alert('Error saving note. Please try again.');
        }
    });

    // Load notes from Firestore
    async function loadNotes() {
        if (!auth.currentUser) return;

        try {
            const notesRef = collection(db, 'notes');
            const q = query(notesRef, where('userId', '==', auth.currentUser.uid));
            const querySnapshot = await getDocs(q);

            notesList.innerHTML = '';
            querySnapshot.forEach((doc) => {
                const note = doc.data();
                const noteElement = document.createElement('div');
                noteElement.className = 'note-item';
                noteElement.innerHTML = `
                    <div class="note-content">
                        <p>${note.content}</p>
                        <span class="note-date">${note.timestamp ? new Date(note.timestamp.toDate()).toLocaleString() : 'Just now'}</span>
                    </div>
                    <button class="btn-icon delete-note" data-id="${doc.id}">
                        <i class="fas fa-trash"></i>
                    </button>
                `;
                notesList.appendChild(noteElement);
            });

            // Add delete functionality
            document.querySelectorAll('.delete-note').forEach(button => {
                button.addEventListener('click', async () => {
                    const noteId = button.dataset.id;
                    try {
                        await deleteDoc(doc(db, 'notes', noteId));
                        loadNotes(); // Reload notes after deletion
                    } catch (error) {
                        console.error('Error deleting note:', error);
                        alert('Error deleting note. Please try again.');
                    }
                });
            });
        } catch (error) {
            console.error('Error loading notes:', error);
        }
    }
}); 