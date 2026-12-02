-- Pre-assign a delivery partner before the order is packed.
--
-- Existing behaviour: admin_assign_delivery only accepted packed/assigned
-- orders and always moved the order to 'assigned'. The store now needs to
-- choose a rider as soon as the order arrives, then confirm and pack it.
--
-- New behaviour:
--   * placed / confirmed -> record the rider and keep the current status.
--   * packed             -> move to 'assigned' (as before).
--   * assigned           -> replace the rider (as before).
--
-- The delivery_assignment row is created in every case, so the rider privacy
-- policies keep working and cancellation still releases the assignment.

create or replace function public.admin_assign_delivery(
  p_order_id uuid,
  p_employee_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_employee public.delivery_employees%rowtype;
  v_note text;
  v_preassign boolean;
begin
  perform private.assert_admin();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.';
  end if;
  if v_order.status not in ('placed', 'confirmed', 'packed', 'assigned') then
    raise exception 'Only orders that are not yet picked up can be assigned to delivery.';
  end if;

  select * into v_employee
    from public.delivery_employees
   where id = p_employee_id and is_active and is_on_duty;
  if not found then
    raise exception 'Choose an active delivery employee who is on duty.';
  end if;

  v_preassign := v_order.status in ('placed', 'confirmed');

  if v_order.assigned_employee_id = p_employee_id
     and (v_preassign or v_order.status = 'assigned') then
    return;
  end if;

  update public.delivery_assignments
     set released_at = now()
   where order_id = p_order_id and released_at is null;

  insert into public.delivery_assignments (order_id, employee_id, assigned_by)
  values (p_order_id, p_employee_id, auth.uid());

  if v_preassign then
    v_note := 'Delivery partner pre-assigned to ' || v_employee.name || '.';
    update public.orders
       set assigned_employee_id = p_employee_id, assigned_at = now()
     where id = p_order_id;
  else
    v_note := case when v_order.status = 'assigned'
      then 'Delivery reassigned to ' || v_employee.name || '.'
      else 'Delivery assigned to ' || v_employee.name || '.'
    end;
    update public.orders
       set status = 'assigned', assigned_employee_id = p_employee_id, assigned_at = now()
     where id = p_order_id;
  end if;

  insert into public.order_events (order_id, status, note, actor, actor_id)
  values (
    p_order_id,
    case when v_preassign then v_order.status else 'assigned' end::public.order_status,
    v_note,
    'admin',
    auth.uid()
  );
end;
$$;

revoke all on function public.admin_assign_delivery(uuid, uuid) from public, anon;
grant execute on function public.admin_assign_delivery(uuid, uuid) to authenticated;
