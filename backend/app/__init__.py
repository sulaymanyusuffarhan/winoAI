"""Kioo AI offline policy and delivery intelligence backend."""

import os

# LangGraph depends on LangChain packages that can support optional remote tracing.
# Kioo explicitly disables that feature so an inherited shell variable cannot make
# document workflow metadata leave the machine.
os.environ["LANGCHAIN_TRACING_V2"] = "false"
os.environ["LANGSMITH_TRACING"] = "false"
