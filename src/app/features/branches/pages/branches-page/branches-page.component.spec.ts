import { FormBuilder } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AccessControlService } from '../../../../core/services/access-control.service';
import { ConfirmDialogService } from '../../../../shared/components/confirm-dialog/confirm-dialog.service';
import { BranchHours } from '../../models/branch-hours.model';
import { Branch } from '../../models/branch.model';
import { BranchService } from '../../services/branch.service';
import { BranchesPageComponent } from './branches-page.component';

describe('BranchesPageComponent hours editor', () => {
  let component: BranchesPageComponent;
  let service: jasmine.SpyObj<BranchService>;
  const monday: BranchHours = {
    id: 'h1', branchId: 'b1', dayOfWeek: 1, openTime: '07:00:00', closeTime: '22:30:00', closed: false
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<BranchService>('BranchService', [
      'updateBranchHours', 'createBranchHours', 'getBranchHours', 'deleteBranchHours'
    ]);
    service.getBranchHours.and.returnValue(of([monday]));
    const access = jasmine.createSpyObj<AccessControlService>('AccessControlService', ['can']);
    access.can.and.returnValue(true);
    component = new BranchesPageComponent(
      new FormBuilder(), service, access,
      jasmine.createSpyObj<ConfirmDialogService>('ConfirmDialogService', ['confirm']),
      {} as ActivatedRoute
    );
  });

  it('loads editable hours and saves changes to the original record', () => {
    component.editingBranch = { id: 'b1' } as Branch;
    component.branchHours = [monday];
    component.editBranchHours(monday);
    expect(component.branchHoursForm.controls.openTime.value).toBe('07:00');
    component.branchHoursForm.patchValue({ openTime: '08:15', closeTime: '21:45', closed: true });
    service.updateBranchHours.and.returnValue(of({ ...monday, openTime: '08:15', closeTime: '21:45', closed: true }));
    component.saveBranchHours();
    expect(service.updateBranchHours).toHaveBeenCalledOnceWith('b1', 'h1', {
      dayOfWeek: 1, openTime: '08:15', closeTime: '21:45', closed: true
    });
    expect(component.editingBranchHours).toBeNull();
    expect(component.savingHours).toBeFalse();
  });

  it('adds and edits draft hours before the branch is created', () => {
    component.branchHoursForm.patchValue({ dayOfWeek: 2, openTime: '08:00', closeTime: '20:00' });
    component.saveBranchHours();
    expect(component.branchHours.length).toBe(1);
    component.editBranchHours(component.branchHours[0]);
    component.branchHoursForm.patchValue({ openTime: '09:00', closed: true });
    component.saveBranchHours();
    expect(component.branchHours.length).toBe(1);
    expect(component.branchHours[0]).toEqual(jasmine.objectContaining({
      dayOfWeek: 2, openTime: '09:00', closeTime: '20:00', closed: true
    }));
    expect(service.createBranchHours).not.toHaveBeenCalled();
    expect(service.updateBranchHours).not.toHaveBeenCalled();
    expect(component.editingBranchHours).toBeNull();
  });

  it('removes a draft schedule and exits editing when that draft is deleted', () => {
    component.branchHours = [{ ...monday, branchId: 'draft', id: 'draft-1' }];
    component.editBranchHours(component.branchHours[0]);
    component.deleteBranchHours(component.branchHours[0]);
    expect(component.branchHours).toEqual([]);
    expect(component.editingBranchHours).toBeNull();
    expect(service.deleteBranchHours).not.toHaveBeenCalled();
  });

  it('shows missing time errors without discarding the selected row', () => {
    component.editBranchHours(monday);
    component.branchHoursForm.controls.openTime.setValue('');
    component.saveBranchHours();
    expect(component.branchHoursForm.controls.openTime.touched).toBeTrue();
    expect(component.editingBranchHours).toBe(monday);
    expect(service.updateBranchHours).not.toHaveBeenCalled();
  });

  it('prevents a second in-flight save and releases the busy state after completion', () => {
    component.editingBranch = { id: 'b1' } as Branch;
    component.branchHours = [monday];
    component.editBranchHours(monday);
    const pending = new Subject<BranchHours>();
    service.updateBranchHours.and.returnValue(pending);
    component.saveBranchHours();
    component.saveBranchHours();
    expect(service.updateBranchHours).toHaveBeenCalledTimes(1);
    expect(component.savingHours).toBeTrue();
    pending.next(monday);
    pending.complete();
    expect(component.savingHours).toBeFalse();
    expect(component.editingBranchHours).toBeNull();
  });
});
