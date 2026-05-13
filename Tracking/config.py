"""
Configuration for MongoDB connection
Reads from environment variables for security
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from root .env file (one level up from Tracking/)
root_dir = Path(__file__).parent.parent
load_dotenv(dotenv_path=root_dir / '.env')

# MongoDB Configuration
CONNECTION_STRING = os.getenv(
    'MONGODB_URI',
    'mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?appName=HealthcareGateway'
)

DATABASE_NAME = os.getenv('MONGODB_DB_NAME', 'HPNS')

# Validate configuration
if '<username>' in CONNECTION_STRING or '<password>' in CONNECTION_STRING:
    print("⚠️  WARNING: MongoDB credentials not configured!")
    print("Please set environment variables:")
    print("  export MONGODB_URI='mongodb+srv://...'")
    print("  export MONGODB_DB_NAME='HPNS'")
    print("\nOr create a .env file in the project root directory with:")
    print("  MONGODB_URI=mongodb+srv://...")
    print("  MONGODB_DB_NAME=HPNS")
