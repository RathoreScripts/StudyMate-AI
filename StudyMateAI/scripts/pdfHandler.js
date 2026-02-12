// Initialize PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.10.377/pdf.worker.min.js';

// Import Firebase modules
import { auth, db } from './auth.js';
import { getStorage, ref, uploadBytes, getDownloadURL, listAll } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-storage.js";
import { collection, addDoc, serverTimestamp, doc, getDoc, updateDoc, query, where, getDocs, orderBy } from "https://www.gstatic.com/firebasejs/11.5.0/firebase-firestore.js";

// Initialize Firebase Storage
let storage;
try {
    storage = getStorage();
    console.log('Firebase Storage initialized successfully');
} catch (error) {
    console.error('Error initializing Firebase Storage:', error);
}

// Function to upload PDF to Firebase Storage
async function uploadPDFToStorage(file) {
    const user = auth.currentUser;
    if (!user) {
        throw new Error('User not authenticated');
    }

    // Create a unique filename using timestamp
    const timestamp = Date.now();
    const uniqueFilename = `${timestamp}_${file.name}`;
    const storageRef = ref(storage, `pdfs/${user.uid}/${uniqueFilename}`);

    try {
        // Upload the file
        const snapshot = await uploadBytes(storageRef, file);
        console.log('PDF uploaded successfully');

        // Get the download URL
        const downloadURL = await getDownloadURL(snapshot.ref);
        console.log('Download URL obtained:', downloadURL);

        return {
            url: downloadURL,
            filename: uniqueFilename,
            originalName: file.name
        };
    } catch (error) {
        console.error('Error uploading PDF:', error);
        throw error;
    }
}

// Function to save PDF metadata to Firestore
async function savePDFMetadata(pdfData, summary, fullText) {
    const user = auth.currentUser;
    if (!user) {
        throw new Error('User not authenticated');
    }

    try {
        const pdfRef = await addDoc(collection(db, 'pdfs'), {
            userId: user.uid,
            fileName: pdfData.originalName,
            storagePath: pdfData.filename,
            downloadURL: pdfData.url,
            summary: summary,
            fullText: fullText,
            fileSize: pdfData.fileSize,
            fileType: pdfData.fileType,
            uploadDate: serverTimestamp(),
            lastAccessed: serverTimestamp()
        });

        // Update user stats
        const userRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userRef);
        if (userDoc.exists()) {
            const currentCount = userDoc.data().totalPdfs || 0;
            await updateDoc(userRef, {
                totalPdfs: currentCount + 1,
                lastActivity: 'PDF Upload'
            });
        }

        // Add to activity log
        await addDoc(collection(db, 'activities'), {
            userId: user.uid,
            type: 'pdf_upload',
            title: 'PDF Uploaded',
            description: `Uploaded ${pdfData.originalName}`,
            timestamp: serverTimestamp(),
            icon: 'file-pdf'
        });

        return pdfRef.id;
    } catch (error) {
        console.error('Error saving PDF metadata:', error);
        throw error;
    }
}

// Function to display uploaded PDFs
async function displayUploadedPDFs() {
    const user = auth.currentUser;
    if (!user) return;

    try {
        // Get PDFs from Firestore
        const pdfsRef = collection(db, 'pdfs');
        const q = query(
            pdfsRef,
            where('userId', '==', user.uid),
            orderBy('uploadDate', 'desc')
        );
        const querySnapshot = await getDocs(q);

        const pdfsList = document.getElementById('pdfsList');
        if (!pdfsList) return;

        pdfsList.innerHTML = '';
        
        querySnapshot.forEach((doc) => {
            const pdf = doc.data();
            const pdfElement = document.createElement('div');
            pdfElement.className = 'pdf-item';
            pdfElement.innerHTML = `
                <div class="pdf-info">
                    <i class="fas fa-file-pdf"></i>
                    <div class="pdf-details">
                        <h4>${pdf.fileName}</h4>
                        <p>Uploaded: ${new Date(pdf.uploadDate?.toDate()).toLocaleDateString()}</p>
                        <p class="file-size">${formatFileSize(pdf.fileSize)}</p>
                    </div>
                </div>
                <div class="pdf-actions">
                    <a href="${pdf.downloadURL}" target="_blank" class="btn btn-sm btn-primary">
                        <i class="fas fa-download"></i> Download
                    </a>
                    <button onclick="viewSummary('${doc.id}')" class="btn btn-sm btn-secondary">
                        <i class="fas fa-eye"></i> View Summary
                    </button>
                    <button onclick="generateQuizFromPDF('${doc.id}')" class="btn btn-sm btn-info">
                        <i class="fas fa-question-circle"></i> Generate Quiz
                    </button>
                </div>
            `;
            pdfsList.appendChild(pdfElement);
        });

        // Update total PDFs count
        const totalPdfs = document.getElementById('total-pdfs');
        if (totalPdfs) {
            totalPdfs.textContent = `${querySnapshot.size} uploaded`;
        }
    } catch (error) {
        console.error('Error fetching PDFs:', error);
    }
}

// Helper function to format file size
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Main function to handle PDF upload and processing
async function extractPdfText() {
    console.log('Starting PDF extraction...');
    const fileInput = document.getElementById('pdfInput');
    const summaryDiv = document.getElementById('summaryResult');
    
    if (!fileInput.files.length) {
        console.log('No file selected');
        return alert("Please upload a PDF");
    }

    const file = fileInput.files[0];
    console.log('File selected:', file.name, 'Size:', file.size);

    // Check if user is authenticated
    const user = auth.currentUser;
    if (!user) {
        console.log('User not authenticated');
        alert('Please sign in to upload PDFs');
        return;
    }

    // Show loading state
    summaryDiv.innerHTML = '<div class="loading-state"><i class="fas fa-spinner fa-spin"></i> Processing PDF...</div>';

    try {
        // Upload to Firebase Storage
        const pdfData = await uploadPDFToStorage(file);
        console.log('PDF uploaded to Storage');

        // Read file for text extraction
        const reader = new FileReader();
        
        reader.onload = async function(event) {
            try {
                console.log('Starting text extraction...');
                const typedarray = new Uint8Array(event.target.result);
                const pdf = await pdfjsLib.getDocument({ data: typedarray }).promise;
                console.log('PDF loaded, number of pages:', pdf.numPages);
                
                let fullText = "";
                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const content = await page.getTextContent();
                    const strings = content.items.map(item => item.str).join(" ");
                    fullText += strings + " ";
                }
                console.log('Text extraction completed');

                // Generate summary
                const summary = simpleSummarizer(fullText);
                console.log('Summary generated');

                // Generate quiz
                const questions = generateQuiz(fullText);
                console.log('Quiz generated');

                // Save to Firestore
                const pdfId = await savePDFMetadata(
                    { ...pdfData, fileSize: file.size, fileType: file.type },
                    summary,
                    fullText
                );
                console.log('Saved to Firestore with ID:', pdfId);

                // Update UI
                summaryDiv.innerHTML = `
                    <div class="summary-container">
                        <h3>PDF Uploaded Successfully!</h3>
                        <p><strong>File Name:</strong> ${file.name}</p>
                        <p><strong>Summary:</strong></p>
                        <p>${summary}</p>
                        <div class="action-buttons">
                            <button class="btn btn-primary" onclick="saveSummary('${encodeURIComponent(summary)}')">
                                <i class="fas fa-save"></i> Save Summary
                            </button>
                            <button class="btn btn-secondary" onclick="displayQuiz(${JSON.stringify(questions)})">
                                <i class="fas fa-question-circle"></i> Generate Quiz
                            </button>
                        </div>
                    </div>
                `;
                console.log('UI updated successfully');

                // Refresh the PDFs list
                displayUploadedPDFs();

            } catch (error) {
                console.error('Error in PDF processing:', error);
                summaryDiv.innerHTML = `
                    <div class="error">
                        <p>Error processing PDF: ${error.message}</p>
                        <p>Please try again or contact support if the problem persists.</p>
                    </div>
                `;
            }
        };

        reader.onerror = function(error) {
            console.error('Error reading file:', error);
            summaryDiv.innerHTML = `
                <div class="error">
                    <p>Error reading PDF file. Please try again.</p>
                </div>
            `;
        };

        reader.readAsArrayBuffer(file);

    } catch (error) {
        console.error('Error in file upload:', error);
        summaryDiv.innerHTML = `
            <div class="error">
                <p>Error uploading PDF: ${error.message}</p>
                <p>Please try again or contact support if the problem persists.</p>
            </div>
        `;
    }
}

// Function to generate quiz from existing PDF
async function generateQuizFromPDF(pdfId) {
    try {
        const pdfDoc = await getDoc(doc(db, 'pdfs', pdfId));
        if (pdfDoc.exists()) {
            const pdf = pdfDoc.data();
            const questions = generateQuiz(pdf.fullText);
            displayQuiz(questions);
        }
    } catch (error) {
        console.error('Error generating quiz:', error);
        alert('Error generating quiz. Please try again.');
    }
}

// Enhanced summarizer with better sentence selection
function simpleSummarizer(text) {
    // Split into sentences
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [];
    
    // Score sentences based on length and position
    const scoredSentences = sentences.map((sentence, index) => {
        const words = sentence.trim().split(/\s+/);
        const length = words.length;
        // Prefer sentences with 10-20 words
        const lengthScore = length >= 10 && length <= 20 ? 2 : 1;
        // Prefer sentences from the beginning
        const positionScore = 1 / (index + 1);
        return {
            sentence: sentence.trim(),
            score: lengthScore * positionScore
        };
    });

    // Sort by score and take top 5
    const topSentences = scoredSentences
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map(item => item.sentence);

    return topSentences.join(" ");
}

// Function to generate quiz questions
function generateQuiz(text) {
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [];
    const questions = [];
    
    // Generate 3-5 questions
    const numQuestions = Math.min(5, Math.max(3, Math.floor(sentences.length / 2)));
    
    for (let i = 0; i < numQuestions; i++) {
        if (i >= sentences.length) break;
        
        const sentence = sentences[i].trim();
        const words = sentence.split(/\s+/);
        
        // Skip very short sentences
        if (words.length < 5) continue;
        
        // Create a question by removing a key word
        const keyWordIndex = Math.floor(Math.random() * words.length);
        const keyWord = words[keyWordIndex];
        words[keyWordIndex] = "_____";
        
        const question = {
            question: words.join(" "),
            correctAnswer: keyWord,
            options: generateOptions(keyWord, sentences)
        };
        
        questions.push(question);
    }
    
    return questions;
}

// Helper function to generate options for MCQs
function generateOptions(correctAnswer, allSentences) {
    const options = [correctAnswer];
    const words = new Set();
    
    // Collect unique words from all sentences
    allSentences.forEach(sentence => {
        sentence.split(/\s+/).forEach(word => {
            if (word.length > 3 && word !== correctAnswer) {
                words.add(word);
            }
        });
    });
    
    // Convert to array and shuffle
    const wordArray = Array.from(words);
    for (let i = wordArray.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [wordArray[i], wordArray[j]] = [wordArray[j], wordArray[i]];
    }
    
    // Add 3 more options
    for (let i = 0; i < 3 && i < wordArray.length; i++) {
        options.push(wordArray[i]);
    }
    
    // Shuffle options
    for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
    }
    
    return options;
}

// Function to display quiz
function displayQuiz(questions) {
    const quizDiv = document.getElementById('quizResult');
    if (!quizDiv) return;
    
    let quizHTML = '<div class="quiz-container">';
    quizHTML += '<h3>Generated Quiz</h3>';
    
    questions.forEach((q, index) => {
        quizHTML += `
            <div class="quiz-question">
                <p><strong>Question ${index + 1}:</strong> ${q.question}</p>
                <div class="quiz-options">
                    ${q.options.map((option, i) => `
                        <label class="quiz-option">
                            <input type="radio" name="q${index}" value="${option}">
                            ${option}
                        </label>
                    `).join('')}
                </div>
            </div>
        `;
    });
    
    quizHTML += `
        <button class="btn btn-primary" onclick="checkAnswers(${JSON.stringify(questions)})">
            Check Answers
        </button>
    </div>`;
    
    quizDiv.innerHTML = quizHTML;
}

// Function to check quiz answers
function checkAnswers(questions) {
    let score = 0;
    questions.forEach((q, index) => {
        const selected = document.querySelector(`input[name="q${index}"]:checked`);
        if (selected && selected.value === q.correctAnswer) {
            score++;
        }
    });
    
    const resultDiv = document.getElementById('quizResult');
    resultDiv.innerHTML += `
        <div class="quiz-result">
            <h4>Your Score: ${score}/${questions.length}</h4>
            <button class="btn btn-secondary" onclick="displayQuiz(${JSON.stringify(questions)})">
                Try Again
            </button>
        </div>
    `;
}

// Function to save the summary
async function saveSummary(summary) {
    try {
        const user = auth.currentUser;
        if (!user) {
            alert('Please sign in to save summaries');
            return;
        }

        const summaryRef = await addDoc(collection(db, 'summaries'), {
            userId: user.uid,
            content: decodeURIComponent(summary),
            timestamp: serverTimestamp(),
            source: 'PDF Upload'
        });

        alert('Summary saved successfully!');
    } catch (error) {
        console.error('Error saving summary:', error);
        alert('Error saving summary. Please try again.');
    }
}

// Make functions available globally
window.extractPdfText = extractPdfText;
window.saveSummary = saveSummary;
window.viewSummary = viewSummary;
window.displayUploadedPDFs = displayUploadedPDFs;
window.generateQuizFromPDF = generateQuizFromPDF;
window.displayQuiz = displayQuiz;
window.checkAnswers = checkAnswers;

// Initialize PDFs display when the page loads
document.addEventListener('DOMContentLoaded', () => {
    displayUploadedPDFs();
}); 