export class CRUDManager {
    init(app) {
        this.app = app;
    }
    
    saveCard(cardData) {
        const processImageUpload = async (imageFile, imageType) => {
            if (!imageFile) return cardData[imageType === 'question' ? 'questionImage' : 'answerImage'];
            
            if (this.app.imageBasePath) {
                const folder = imageType === 'question' ? 'images_questions' : 'images_reponses';
                return `${folder}/${imageFile.name}`;
            }
            
            return imageFile.name;
        };
        
        Promise.all([
            processImageUpload(this.app.currentQuestionImageFile, 'question'),
            processImageUpload(this.app.currentAnswerImageFile, 'answer')
        ]).then(([questionImage, answerImage]) => {
            cardData.questionImage = questionImage;
            cardData.answerImage = answerImage;
            
            this.app.currentQuestionImageFile = null;
            this.app.currentAnswerImageFile = null;
            
            if (cardData.id) {
                const index = this.app.flashcards.findIndex(c => c.id == cardData.id);
                if (index !== -1) {
                    this.app.flashcards[index] = {
                        ...this.app.flashcards[index],
                        question: cardData.question,
                        questionImage: cardData.questionImage,
                        answer: cardData.answer,
                        answerImage: cardData.answerImage
                    };
                }
            } else {
                const newId = Date.now();
                this.app.flashcards.push({
                    id: newId,
                    question: cardData.question,
                    questionImage: cardData.questionImage,
                    answer: cardData.answer,
                    answerImage: cardData.answerImage,
                    box: 1,
                    lastReview: Date.now()
                });
            }
            
            this.app.saveFlashcards();
            this.app.ui.hideCardEditor();
            
            if (!document.getElementById('cards-list-container').classList.contains('hidden')) {
                this.app.ui.showCardsList(this.app.currentBoxNumber, this.app.flashcards, this.app.reviewIntervals);
            }
        });
    }
    
    deleteCard(cardId) {
        const index = this.app.flashcards.findIndex(c => c.id == cardId);
        if (index !== -1) {
            this.app.flashcards.splice(index, 1);
            this.app.saveFlashcards();
            this.app.ui.hideCardViewer();
            
            if (!document.getElementById('cards-list-container').classList.contains('hidden')) {
                this.app.ui.showCardsList(this.app.currentBoxNumber, this.app.flashcards, this.app.reviewIntervals);
            }
        }
    }
    
    loadFlashcards(csvName) {
        const saved = localStorage.getItem(`leitnerFlashcards_${csvName}`);
        if (saved) {
            try {
                this.app.flashcards = JSON.parse(saved);
                this.app.currentCSV = csvName;
                this.app.updateBoxes();
                return true;
            } catch (e) {
                console.error('Erreur de chargement des flashcards:', e);
            }
        }
        
        this.app.flashcards = [];
        return false;
    }
    
    saveCSVList() {
        const csvList = [];
        const selector = document.getElementById('csv-selector');
        
        for (let i = 1; i < selector.options.length; i++) {
            csvList.push(selector.options[i].value);
        }
        
        localStorage.setItem('leitnerCSVList', JSON.stringify(csvList));
    }
    
    exportToCSV() {
        if (this.app.flashcards.length === 0) {
            alert('Aucune carte à exporter!');
            return;
        }
        
        let csvContent = "question_content,question_content_image,answer_content,answer_content_image,box_number,last_reviewed\n";
        
        this.app.flashcards.forEach(card => {
            const row = [
                `"${card.question.replace(/"/g, '""')}"`,
                card.questionImage ? `"${this.getRelativeImagePath(card.questionImage, 'question').replace(/"/g, '""')}"` : '',
                `"${card.answer.replace(/"/g, '""')}"`,
                card.answerImage ? `"${this.getRelativeImagePath(card.answerImage, 'answer').replace(/"/g, '""')}"` : '',
                card.box,
                `"${new Date(card.lastReview).toISOString().split('T')[0]}"`
            ];
            csvContent += row.join(',') + '\n';
        });
        
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        
        const fileName = this.app.csvSavePath ? 
            `${this.app.csvSavePath}/${this.app.currentCSV}.csv` : 
            `${this.app.currentCSV}.csv`;
        
        link.setAttribute('download', fileName);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
    
    getRelativeImagePath(imagePath, imageType) {
        if (!imagePath || !this.app.imageBasePath) return imagePath;
        
        if (imagePath.includes('images_questions/') || imagePath.includes('images_reponses/')) {
            return imagePath;
        }
        
        const folder = imageType === 'question' ? 'images_questions' : 'images_reponses';
        return `${folder}/${imagePath}`;
    }
    
    importFromCSV(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const csvContent = e.target.result;
                this.app.parseAndLoadCSV(csvContent, file.name);
            } catch (error) {
                alert('Erreur lors de l\'importation: ' + error.message);
            }
        };
        reader.readAsText(file);
    }
}