# Working in Work-JATT

Read [Skyport design and playtesting](docs/SKYPORT_DESIGN.md) before work.
For dashboard, inventory and launch behavior also read the relevant section of
[README](README.md) and [Yorko Bay trip checks](docs/yorko-bay.md). Keep the
dashboard usable without graphics, private content or an active workspace.

Use disposable loopback fixtures and synthetic data for tests. Never use a
running dashboard, a user's saves or live workspace operations as test data.
Keep local exports, media, traces and provider implementations out of Git.

At handoff, update the relevant decision, regression and dated evidence in the
design supplement. Say what remains untested, especially any human playtest.
Use the existing checklists instead of creating a second design guide.
