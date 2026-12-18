# StudentWallet team

Project 7, practice group 03P, SDU University, 2026.

| Member | Role | Main results |
|---|---|---|
| Nurbay Kengessov | Back end | FastAPI server and REST API, authentication (JWT, bcrypt), access rules, budget and daily limit calculations, database models and migrations |
| Madina Abenova | Front end | React website: forms, dashboard, charts, history; idea and first version of the monthly reports |
| Yeskendir Yeraly | AI system | WALL·E chat assistant, AI budget distribution, expense categorization from a phrase, connection to the local model through Ollama |
| Yersultan Begzhan | QA and testing | QA test cases in Given/When/Then form, QA test sheets, bug reports, regression testing, usability sessions with students |
| Aliya Toregeldiyeva | Data model and documentation | ER diagram, presentation and video, project report and documentation |

## How we worked

- Work was planned by user stories with story points and priorities, see [docs/user-stories.md](docs/user-stories.md).
- The code is kept on GitHub. Larger parts were developed in separate branches and pull requests (for example bill splitting, the AI assistant, the QA tests).
- Tests run automatically in GitHub Actions on every push.
- Defects found by QA were fixed and protected by regression tests (D-1 to D-8 in the documentation).

The responsible person for every user story is listed in section 2 of the [project documentation](docs/Project%207%20documentation%20-%2003P.pdf).
