from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user, get_session
from app.core.errors import AppError
from app.models import Address, Order, User
from app.schemas.address import AddressCreate, AddressPublic, AddressUpdate
from app.schemas.auth import UserPublic
from app.schemas.user import UserUpdate
from app.schemas.orders import OrderPublic

router = APIRouter(tags=['Customer profile'])


@router.get('/users/me', response_model=UserPublic)
def get_profile(user: User = Depends(get_current_user)) -> UserPublic:
    return UserPublic.model_validate(user)


@router.patch('/users/me', response_model=UserPublic)
def update_profile(
    payload: UserUpdate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> UserPublic:
    updates = payload.model_dump(exclude_unset=True)
    if 'email' in updates and updates['email'] != user.email:
        existing = session.scalar(select(User.id).where(func.lower(User.email) == updates['email'], User.id != user.id))
        if existing:
            raise AppError(409, 'email_in_use', 'That email address is already in use.')
    if 'mobile' in updates and updates['mobile'] != user.mobile:
        existing = session.scalar(select(User.id).where(User.mobile == updates['mobile'], User.id != user.id))
        if existing:
            raise AppError(409, 'mobile_in_use', 'That mobile number is already in use.')
    for field, value in updates.items():
        setattr(user, field, value)
    session.commit()
    session.refresh(user)
    return UserPublic.model_validate(user)


@router.get('/addresses', response_model=list[AddressPublic])
def list_addresses(user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> list[AddressPublic]:
    rows = session.scalars(select(Address).where(Address.user_id == user.id).order_by(Address.is_default.desc(), Address.created_at.desc()))
    return [AddressPublic.model_validate(row) for row in rows]


@router.post('/addresses', response_model=AddressPublic, status_code=status.HTTP_201_CREATED)
def create_address(payload: AddressCreate, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> AddressPublic:
    has_default = session.scalar(select(Address.id).where(Address.user_id == user.id, Address.is_default.is_(True))) is not None
    address_data = payload.model_dump()
    if payload.is_default or not has_default:
        session.query(Address).filter(Address.user_id == user.id).update({Address.is_default: False})
        address_data['is_default'] = True
    address = Address(user_id=user.id, **address_data)
    session.add(address); session.commit(); session.refresh(address)
    return AddressPublic.model_validate(address)


def _owned_address(address_id: UUID, user: User, session: Session) -> Address:
    address = session.scalar(select(Address).where(Address.id == address_id, Address.user_id == user.id))
    if not address:
        raise AppError(404, 'address_not_found', 'The address was not found.')
    return address


@router.patch('/addresses/{address_id}', response_model=AddressPublic)
def update_address(address_id: UUID, payload: AddressUpdate, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> AddressPublic:
    address = _owned_address(address_id, user, session)
    updates = payload.model_dump(exclude_unset=True)
    if updates.get('is_default'):
        session.query(Address).filter(Address.user_id == user.id, Address.id != address.id).update({Address.is_default: False})
    for field, value in updates.items():
        setattr(address, field, value)
    session.commit(); session.refresh(address)
    return AddressPublic.model_validate(address)


@router.delete('/addresses/{address_id}', status_code=status.HTTP_204_NO_CONTENT)
def delete_address(address_id: UUID, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> Response:
    address = _owned_address(address_id, user, session)
    session.delete(address); session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get('/orders/me', response_model=list[OrderPublic])
def list_my_orders(user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> list[OrderPublic]:
    rows = session.scalars(
        select(Order).where(Order.user_id == user.id).options(selectinload(Order.items)).order_by(Order.created_at.desc())
    )
    return [OrderPublic.model_validate(row) for row in rows]
