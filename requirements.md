# RepoViva requirements

RepoViva helps students learn how their own code works before a project review or interview. It reads a student's GitHub project, asks where something happens, gives hints if they are stuck, and asks them to explain why it works that way.

## Step 2: Functional requirements

### Student requirements

- **FR-01:** Register and log in.
- **FR-02:** Submit a public GitHub project link.
- **FR-03:** Receive questions based on their own code.
- **FR-04:** Search their project and select the lines that answer a "find it" question.
- **FR-05:** Request hints when stuck.
- **FR-06:** Explain why the code works that way, by typing or voice.
- **FR-07:** Answer follow-up questions.
- **FR-08:** View results, including points covered, points missed and hints used.
- **FR-09:** View past sessions and weak areas.
- **FR-10:** Share results with a mentor.

### Mentor requirements

- **FR-11:** Register and log in.
- **FR-12:** View results shared by their students.
- **FR-13:** Identify the weak areas of each student.
- **FR-14:** Add feedback to a session.

### AI interviewer requirements

- **FR-15:** Read and analyse the submitted project.
- **FR-16:** Generate questions linked to specific files and lines.
- **FR-17:** Give step-by-step hints: folder, then file, then exact lines.
- **FR-18:** Judge whether an explanation is correct, using the code as evidence.
- **FR-19:** Ask follow-up questions based on the student's answer.

## Step 3: Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-01 | Support an initial batch of 114 registered students and their mentors. |
| NFR-02 | Show the first question within 10 seconds for 95% of projects with up to 200 code files, with 30 students using it at the same time. |
| NFR-03 | Students should never access another student's results. Mentors should see only the results shared with them. |
| NFR-04 | The application should support mobile and desktop layouts. |
| NFR-05 | The initial deployment, including AI usage, should fit within the student's hosting budget. |
| NFR-06 | Adding a new question type or programming language should require minimal code changes. |
| NFR-07 | A GitHub, AI or network failure should produce a clear error and preserve the student's typed answer. |
| NFR-08 | Every question and hint should point to a file and lines that exist in the submitted project. |
| NFR-09 | AI marking should agree with a human reviewer on at least 80% of a test set of 100 answers. |
| NFR-10 | The application should only read submitted code, never run it. AI keys should never be visible in the browser. |
