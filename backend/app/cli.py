import argparse
import getpass
import re

from sqlalchemy import func, select, text

from app.db.session import SessionLocal
from app.models import User
from app.core.security import hash_password


def create_first_admin() -> None:
    if input('Create the first Stillform administrator in the configured database? [y/N] ').strip().lower() != 'y':
        print('Cancelled.')
        return
    with SessionLocal() as session:
        if session.scalar(select(func.count(User.id)).where(User.role == 'admin')):
            raise SystemExit('First-admin setup is disabled because an administrator already exists. Use a trusted database operator for additional admins.')
    full_name = input('Administrator full name: ').strip()
    email = input('Administrator email: ').strip().lower()
    mobile = input('Administrator mobile (E.164, e.g. +919876543210): ').strip()
    password = getpass.getpass('Administrator password (12+ characters): ')
    confirmation = getpass.getpass('Confirm password: ')
    if not full_name or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email) or not re.fullmatch(r'\+[1-9]\d{7,14}', mobile) or len(password) < 12 or password != confirmation:
        raise SystemExit('Admin setup stopped: provide all fields, matching passwords, and at least 12 password characters.')

    with SessionLocal() as session:
        session.execute(text('SELECT pg_advisory_xact_lock(735142381)'))
        admin_count = session.scalar(select(func.count(User.id)).where(User.role == 'admin')) or 0
        if admin_count:
            raise SystemExit('First-admin setup is disabled because an administrator already exists. Use a trusted database operator for additional admins.')
        if session.scalar(select(User.id).where((func.lower(User.email) == email) | (User.mobile == mobile))):
            raise SystemExit('An account already uses that email or mobile. No account was changed.')
        session.add(User(full_name=full_name, email=email, mobile=mobile, password_hash=hash_password(password), role='admin'))
        session.commit()
    print('First administrator created. Sign in at /admin/login.')


def main() -> None:
    parser = argparse.ArgumentParser(description='Stillform trusted local administration commands')
    parser.add_argument('command', choices=['create-first-admin'])
    command = parser.parse_args().command
    if command == 'create-first-admin':
        create_first_admin()


if __name__ == '__main__':
    main()
