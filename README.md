Telegram Correspondence Info
Simple HTML tool to view stats from a Telegram chat export (result.json). Works offline in your browser, nothing is uploaded anywhere.
Modules:
• Timeline: Messages per day chart. Has Linear and Smooth modes, plus toggles for each user and total count.
• 01 / Overview: Total messages, active/empty days, daily average, and max messages in one day.
• Patterns:
	• Period Balance: Splits the whole chat duration into 5 equal time chunks (W1–W5, from start to end) to show how message ratio changed over time.
	• Hourly Density: Message count by hour of the day (00:00–23:00).
	• Pattern Intersections: Counters for quick replies, rapid bursts (multiple messages in a row), night messages, long messages, media/links, and sessions separated by 6+ hour gaps.
• Frequent Words: Unique word count and top 10 words (total and per user).
• Participants: Side-by-side stats (total messages, percentage, daily average, single-day record, active days, and average words per message).
• 02 / Rhythm: Who writes first after a 6+ hour pause, who sends the first message of the day, and longest daily streak.
Usage:
1. In Telegram Desktop, open a chat -> More (⋮) -> Export chat history -> select JSON format.
2. Download and unzip the archive, open index.html in any browser.
3. Drop your result.json file onto the page