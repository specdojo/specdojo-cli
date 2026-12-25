---
specdojo:
  id: specdojo:tsd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:tsd-rulebook
  sample: specdojo:tsd-sample
  translated_from:
    locale: ja
    source_hash: c234a44b87bf905baca3787c9dc3522ff4f8cb53370bf9a7de2a3d69f8360300
    date: "2026-12-25"
---

# Detailed Technology Stack Definition by Technology Area (TSD) Recipe

This recipe shows how to create a document with which another person in charge can reproduce the adopted technologies and execution platform in the target environment and judge whether they are ready to use.

## 1. How to use this recipe

- A TSD takes over the usage situations and quality conditions that the higher-level design and the non-functional requirements call for (Why), defines the setting values to adopt and the state to reach (What), and achieves them with the operations for installation, connection, checking, and recovery (How). Make it possible to trace from an adopted value to the operation that applies it and to the check result, by the names of the setting items and the check items (Trace).
- Prepare “Information to collect” as notes first, then write in the order of “Overall procedure”.
- When you finish writing, reread the document with “Viewpoints”, and check it with “Final checks”.

## 2. Information to collect

Do not collect secret values. In the notes, mark points that you cannot confirm with _TODO_, points that have not been decided with _UNDECIDED_, and premises assumed for the time being with _ASSUMPTION_.

| Item                               | Information to collect                                                                                                                      | Where to get it                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Purpose of use                     | Who is to become able to do what, and the responsibilities and quality conditions to meet                                                   | Higher-level design, non-functional requirements                                                                    |
| Document boundary                  | Whether the authoritative source is in the technology stack index, the platform definition, the connection settings, or the usage procedure | Technology stack index, existing TSDs                                                                               |
| Environment and permissions        | The OS, runtime, user, permissions, versions of dependencies, and resources for each place of execution                                     | Checking in the target environment, asking the person in charge of setup                                            |
| Placement and paths                | The placement of processes, the direction of communication, the listening and destination addresses, and the range of exposure              | Structure diagrams, network settings                                                                                |
| Facts about the settings           | The installed versions, the effective setting values, where they are saved, the order of priority, and whether a restart is needed          | Results of displaying and querying in the target environment                                                        |
| Adoption decisions                 | The values already decided and the recommended candidates, and the constraints on compatibility, licenses, and resources                    | `decision` items in the project register, official information, asking the person in charge of technology selection |
| Authentication mechanism           | The authentication method, how secrets are obtained, stored, and injected, and whether specific connection destinations may be published    | Asking the administrator of the platform                                                                            |
| Records of checks                  | The minimum successful use, the expected result, and the environment, versions, and date of the check                                       | Execution records of the checks                                                                                     |
| Continued use and impact of change | The state that remains after a disconnection, restart, or rebuild, conflicts with the old method, and the state lost on removal             | Trying it in the target environment, asking the person in charge of operations                                      |

When you delegate the investigation or selection of technologies to an agent, write the range you delegate in the input when filing the item, and write an instruction for a particular section in that section of the template (example: in “Adopted technologies and settings”, `_CONTEXT_: Compare the mainstream frameworks, and propose the reasons for selection and the values to adopt`).

## 3. Overall procedure

1. Put the purpose of use into one sentence, and write out the state of the person who starts reading and the state to reach that is checked after reading. If independent purposes are mixed, split them into separate documents here. This state to reach determines the range of the other sections.
2. Decide whether to put initial setup, connection settings, and daily use together in one document or to split them. Put them together if the same reader works through them continuously under the same premises; split them if multiple clients connect to a platform that has already been built, or if only connection and resumption are repeated.
3. Give names to the connection source, the host, and the containers, and draw “Overall structure and connection paths” first. The later sections can then use these names consistently for the places of execution and storage.
4. In “Target environment and prerequisites”, write the environment and permissions for each name.
5. In “Adopted technologies and settings”, decide the adopted values, and separate them from recommended candidates, optional choices, and undecided matters.
6. In “Installation and initial settings” and “Connection settings and handling of secrets”, work out the order in which the adopted values are applied.
7. Divide “Operation check” into stages from starting the platform to final use, and decide where to return to when each stage fails.
8. In “Continued use and operation” and “Update, recovery, and removal”, write the impact of disconnection, restart, rebuild, and migration.
9. Build “Constraints and troubleshooting” by symptom, starting from the places that failures in the operation check lead to. Writing the operation check first makes the symptoms correspond to the places to check.
10. In “Reference information”, gather the basis for the adoption decisions and the procedures.
11. Write “Overview and position in the documentation” last. If you write the range covered and the start conditions of the separate documents after the other sections are decided, they do not drift from the actual content.
12. Reread the body, setting examples, and output examples to confirm that they may be published.

## 4. Writing each section

### 4.1. Overview and position in the documentation

Questions:

- Which of initial setup, connection, and daily use does the document cover, and what does the reader finish before starting to read?
- In which document is the work that is not covered done?

Tips:

- Do not copy the reasons for adoption from the technology stack index or the purposes of the higher-level design; replace them with references.
- If the wording leaves the range covered undecided, such as “summarizes the settings of related technologies”, return to the state to reach in step 1.

### 4.2. Target environment and prerequisites

Questions:

- Where are the commands executed? Who executes them? In which shell and working directory?
- Are there conditions that change with the OS or the version?

Tips:

- When you are about to write “locally”, ask the person in charge of setup whether it is the terminal, the host, or a container.
- Ask separately about the environment that was actually measured and the generally recommended environment, and write them in different rows.

### 4.3. Overall structure and connection paths

Questions:

- Which process runs where? What connects to what?
- Do the listening address, the destination address, and the range of exposure correspond?

Tips:

- Draw the boundaries of the terminal, host, and containers first, and for name resolution, port forwarding, and tunnels, connect the entrance and exit of each path.
- If you write everything as `localhost`, it becomes unclear which environment an address belongs to.

### 4.4. Adopted technologies and settings

Questions:

- What was the value adopted to satisfy?
- Which reaches the running process, the settings file or the environment variable?

Tips:

- For each value, ask which of “measurement, decision, or official information” is its basis. Do not put a version, capacity, or degree of parallelism with no basis among the adopted values.
- When you adopt a recommended value, check whether there is a record of the decision to adopt it.
- For items set in a GUI, actually open the screen and check the names of the items and where they are saved.

### 4.5. Installation and initial settings

Questions:

- What is installed first, and which storage location is changed?
- Can the existing user settings be kept? What is affected by a restart?

Tips:

- For each change, decide whether it is “an addition, a partial change, or a full replacement” before writing the procedure. If you place a setting example without deciding this, it is easily read as overwriting the whole file.
- Ask the administrator about the backup to take before applying the change, and about the impact of a restart on existing sessions.

### 4.6. Connection settings and handling of secrets

Questions:

- Do the registered name of the connection destination, the name selected in the client, and the identifier in the request correspond?
- May the values in the examples be published?

Tips:

- Without reading the secret values, ask the administrator how the settings work and whether they may be published.
- Do not hide ports and generic host names uniformly just because they are connection information. For a specific name that may or may not be publishable, write _TODO_ and whom to ask.

### 4.7. Operation check

Questions:

- Which of startup, connectivity, authentication, resolution of identifiers, and actual use was checked?
- On failure, to which premise one step back do you return?

Tips:

- Check effective values and versions with a dedicated display or query. You cannot infer from successful connectivity that the settings have been applied.
- When you cover load or response time, keep the input size, degree of parallelism, first or repeated execution, measurement method, and point at which pass or fail is decided the same across measurements.

### 4.8. Continued use and operation

Questions:

- Where do you return to after a disconnection, and what does not resume by reconnecting alone?
- Where are the settings, the authentication state, the work data, and running sessions stored?

Tips:

- Cause a communication disconnection, a process restart, and an environment rebuild one at a time on a trial basis, and check the result.
- Do not start writing the monitoring team structure or backup policy of the organization; hand them over to the person in charge of operations design.

### 4.9. Constraints and troubleshooting

Questions:

- From which symptom do you suspect a failure at which stage?
- Which constraints have been confirmed, and which conditions have not been checked yet?

Tips:

- List the steps so that observable information is checked before settings are deleted or anything is reinstalled.
- Write anything whose cause has not been determined as a hypothesis.

### 4.10. Update, recovery, and removal

Questions:

- Can it coexist with the old method? What is stopped and what is saved before the change?
- Which check result leads to switching back?

Tips:

- Identify conflicting listeners, automatic startup, and storage locations first.
- Treat deleting data as a choice separate from removal, and ask about the impact and whether the data can be restored.

### 4.11. Reference information

Questions:

- With which materials or check records can the claims in the adoption decisions and procedures be checked again?
- Are the version applied and the date of the check known?

Tips:

- Do not list everything you read for reference as a basis. The top page of a product alone does not show what it supports.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which purpose of use or quality condition each row of the adopted settings responds to. For a row that cannot be traced back, ask for the reason for adoption before adding values.
2. For each adopted value, check whether there are an operation that applies it and a check of the effective value. Look separately at the value visible in the shell and the value that the resident process receives.
3. Compare the identifiers in three places, namely the registration, the selection, and the request used for the check, and look for disagreements.
4. For each description that looks as if it has been checked, check whether there is a check record; if not, return it to _TODO_ or _ASSUMPTION_.
5. Look for places that hold the same setting values as a separate document, move them to the authoritative side, and leave only the differences on the referring side.

## 6. Good and bad examples

| Viewpoint                          | Good example                                                                                                                                          | Bad example                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| How to split documents             | Separate platform installation from connection, and write in the connection document only the check that the platform is complete and the differences | Reproduce the same installation and settings in both of the split documents                          |
| Place of execution                 | Start it on the host, and check connectivity from the connection source container                                                                     | Only “execute it on the terminal”, without identifying the place                                     |
| Basis for values                   | Separate the values adopted at present from the recommended candidates, and attach the conditions for deciding to undecided matters                   | Make the version, capacity, and degree of parallelism of a model example required as they are        |
| Applying settings                  | Show where the settings are saved and their order of priority, and look up the effective values of the target process after applying them             | Assert that all settings have been applied from only the value in the shell or a response of the API |
| Integration with existing settings | Keep the existing connection destinations and add the target item                                                                                     | Replace the whole existing file with the setting example unconditionally                             |
| Continued use                      | Distinguish reconnecting after a disconnection from resuming the processing                                                                           | State that processing in progress also resumes automatically as long as the history is saved         |
| Secrets                            | Place `<TOKEN>`, and show how to inject it from secret management at execution                                                                        | Paste a URL with an actual token or the full text of the authentication settings                     |

## 7. Viewpoints

| Viewpoint               | What to check                                                                                                                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document boundary       | Whether the starting state and the state to reach of the document are clear, and the authoritative source and differences of settings split into separate documents can be traced |
| Reproducibility         | Whether another person in charge can identify the place of execution, the shell, and what to change, and follow the same procedure                                                |
| Certainty of decisions  | Whether adopted values, recommended candidates, optional choices, undecided matters, and hypotheses are kept separate                                                             |
| Continuity and recovery | Whether the states kept and lost on disconnection, restart, and rebuild correspond to the operations for resuming and switching back                                              |
| Boundary of delegation  | Whether the document avoids writing too much about the internal design, the detailed API, and the operations policy of the organization                                           |

## 8. Final checks

- Each row of the adopted settings corresponds to a purpose of use, and can be traced to the operation that applies it and to the check result.
- The names in the structure match the place of execution of each operation.
- A check without a check record is not written as a success.
- There are no secret values in the body, setting examples, output examples, or log examples.
