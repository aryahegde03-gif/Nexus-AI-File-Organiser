import os
from pathlib import Path

def create_mocks():
    target_dir = Path("c:/Users/aryah/Desktop/file_organiser_app/scan_target")
    target_dir.mkdir(parents=True, exist_ok=True)
    
    # We want to create files in a messy/unorganized way first, so the organizer can clean them up.
    # Note: We will delete existing folders in scan_target if they are already organized so the user starts fresh.
    import shutil
    for item in target_dir.iterdir():
        if item.is_dir():
            shutil.rmtree(item)
        else:
            item.unlink()
            
    files = {
        # Career
        "resume_draft_2025.txt": "Resume for Arya. Skills: Python, React, JavaScript, SQL. Experience: Software Engineer Intern. Education: BS in Computer Science.",
        "Cover_Letter_Google_Final.txt": "Cover Letter. Dear Hiring Manager at Google, I am writing to express my interest in the Software Engineer position. I have strong experience in React and python.",
        "AWS_Cloud_Practitioner_Certificate.txt": "AWS Certified Cloud Practitioner. Certification ID: AWS-9302-12. Date: October 2025.",
        "Google_Internship_Offer_Letter.txt": "Google Internship Offer Letter. We are pleased to offer you a position as Software Engineer Intern. Salary: $50/hr. Start Date: Sept 2026.",

        # College
        "dbms_lab4_query.txt": "DBMS Lab 4 Assignment. SQL queries for database schema, select join, insert into student table. Semester 4. Course: Database Management Systems.",
        "ai_assignment_2.txt": "AI Assignment 2: Machine learning model evaluation, precision and recall, decision trees. Due date: Tomorrow. Course: Artificial Intelligence, Semester 4.",
        "notes_lecture_5.txt": "DBMS Lecture 5 Notes. Transaction Management, ACID properties, isolation levels. Semester 4.",
        "computer_networks_project.txt": "Computer Networks Project Proposal. TCP/IP socket programming chat application. Semester 3. Course: Computer Networks.",
        
        # Finance
        "electricity_bill_june_2026.txt": "Electricity Bill Invoice. Account Number: 182-392-12. Amount Due: $142.50. Due Date: July 3, 2026. Urgent action required.",
        "amazon_invoice_381.txt": "Amazon Order Invoice. Items: Ergonomic keyboard, USB-C hub. Total: $89.99. Purchased from Amazon India.",
        "w2_tax_document_2025.txt": "W2 Tax Statement. Year: 2025. Employer: Tech Corp. Wages, tips, and other compensation.",
        "bank_statement_january.txt": "Chase Bank Statement. Account: Checking 1829. Starting balance: $5420.00. Ending balance: $6210.00.",

        # Personal
        "passport_scan.txt": "PASSPORT SCAN. Country: India. Passport Number: Z910293. Name: Arya. Expiry: 2032.",
        "apartment_lease_agreement.txt": "Apartment Lease Agreement. Signed on June 1, 2026. Monthly rent: $1800. Landlord: Prime Properties.",

        # Travel
        "flight_ticket_paris.txt": "Air France Flight Ticket. Flight AF188, departure Paris CDG to Delhi DEL. Date: Aug 15, 2026.",
        "hotel_booking_paris.txt": "Paris Hotel Booking Confirmation. Hotel: Le Parisien. Check-in: Aug 15, 2026. Check-out: Aug 22, 2026.",

        # Programming
        "main.py": "# Python project file\nimport os\n\ndef main():\n    print('Hello World')\n\nif __name__ == '__main__':\n    main()",
        "App.tsx": "// React app component\nimport React from 'react';\nexport function App() {\n  return <div>Vite React</div>;\n}",

        # Media (We simulate image/screenshot data by just creating empty/small files with matching names)
        "Screenshot 2026-06-15.png": "SIMULATED_SCREENSHOT_DATA",
        "IMG_3812.jpg": "SIMULATED_PHOTO_DATA",
        
        # Archive (We will simulate an old file by setting its modification date back in history)
        "old_project_backup.zip": "Archive of old coding project from 2023.",

        # Trash Candidates / Duplicates
        "duplicate_resume_v1.txt": "Resume for Arya. Skills: Python, React, JavaScript, SQL. Experience: Software Engineer Intern. Education: BS in Computer Science.",  # Identical content to resume_draft_2025.txt
        "temporary_log_12.log": "Temp file log. Debug: true. Connection established. Process finished.",
        
        # Inbox / Unknown
        "unknown_file_xyz.dat": "Random binary data 0101010101010101001010111"
    }

    for name, content in files.items():
        file_path = target_dir / name
        file_path.write_text(content)
        
        # Let's modify file mtime for the archive file to make it look old (> 2 years)
        if "old_project_backup" in name:
            # 3 years ago
            three_years_ago = 1782976800 - (3 * 365 * 24 * 60 * 60)
            os.utime(str(file_path), (three_years_ago, three_years_ago))

    print(f"Created {len(files)} mock files in {target_dir}")

if __name__ == "__main__":
    create_mocks()
