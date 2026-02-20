const fileInput = document.getElementById('file-upload');
const uploadForm = document.getElementById('upload-form');
const fileNameLabel = document.getElementById('filename');
const uploadBar = document.getElementById('upload-bar');
const convertBar = document.getElementById('convert-bar');
const progressContainer = document.getElementById('progress-container');
const finalStatus = document.getElementById('final-status');
const resultContainer = document.getElementById('result-container');

function resetUiState() {
    uploadBar.style.width = '0%';
    convertBar.classList.remove('working');
    progressContainer.style.display = 'none';
    resultContainer.style.display = 'none';
    finalStatus.textContent = '';
}

function triggerDownload(blob) {
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.download = 'offlinespeedcams.dat';
    link.click();
    window.URL.revokeObjectURL(link.href);
}

fileInput.addEventListener('change', function () {
    fileNameLabel.textContent = this.files[0] ? this.files[0].name : '';
    resultContainer.style.display = 'none';
});

uploadForm.addEventListener('submit', function (event) {
    event.preventDefault();

    if (!fileInput.files[0]) {
        alert('Veuillez sélectionner un fichier .txt');
        return;
    }

    const formData = new FormData();
    formData.append('file', fileInput.files[0]);

    const xhr = new XMLHttpRequest();
    xhr.responseType = 'blob';

    progressContainer.style.display = 'block';
    uploadBar.style.width = '0%';
    convertBar.classList.remove('working');
    finalStatus.textContent = '';

    xhr.upload.addEventListener('progress', function (progressEvent) {
        if (!progressEvent.lengthComputable) {
            return;
        }

        const percent = (progressEvent.loaded / progressEvent.total) * 100;
        uploadBar.style.width = `${percent}%`;
        if (percent >= 100) {
            convertBar.classList.add('working');
            finalStatus.textContent = 'Le serveur trie les radars...';
        }
    });

    xhr.onload = function () {
        convertBar.classList.remove('working');

        if (xhr.status !== 200) {
            const reader = new FileReader();
            reader.onload = function () {
                alert(reader.result || 'Erreur lors de la conversion.');
            };
            reader.readAsText(xhr.response);
            return;
        }

        progressContainer.style.display = 'none';
        resultContainer.style.display = 'block';
        finalStatus.textContent = 'Conversion terminée.';
        triggerDownload(xhr.response);
    };

    xhr.onerror = function () {
        resetUiState();
        alert('Erreur réseau pendant la conversion.');
    };

    xhr.open('POST', '/convert', true);
    xhr.send(formData);
});
