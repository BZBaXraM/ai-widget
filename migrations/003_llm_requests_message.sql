-- Удаление старых диалогов обнуляет llm_requests.message_id: без индекса каждая удалённая реплика читает весь журнал.
CREATE INDEX IF NOT EXISTS llm_requests_message_idx ON llm_requests (message_id);
