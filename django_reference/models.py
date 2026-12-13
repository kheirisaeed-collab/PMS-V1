# -*- coding: utf-8 -*-
"""
Django 5 + PostgreSQL Models — Sepehr Enterprise Management System
Complete 18-Table Relational Schema with Auto Shamsi Dates, Duration & PendingDays
"""
import uuid
import jdatetime
from datetime import date, datetime
from django.db import models
from django.db.models import Sum


class LookupInstitution(models.Model):
    title = models.CharField(max_length=150, verbose_name="عنوان موسسه")
    code = models.CharField(max_length=40, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "lkp_Institutions"


class LookupPriority(models.Model):
    title = models.CharField(max_length=100, verbose_name="اولویت")
    sort_order = models.PositiveIntegerField(default=1, verbose_name="ترتیب عددی")

    class Meta:
        db_table = "lkp_Priorities"
        ordering = ["sort_order"]


class LookupMainGroup(models.Model):
    title = models.CharField(max_length=150, verbose_name="گروه اصلی")

    class Meta:
        db_table = "lkp_MainGroups"


class LookupCategory(models.Model):
    main_group = models.ForeignKey(LookupMainGroup, on_delete=models.CASCADE, related_name="categories")
    title = models.CharField(max_length=150, verbose_name="دسته‌بندی")

    class Meta:
        db_table = "lkp_Categories"


class LookupProgramTitle(models.Model):
    title = models.CharField(max_length=150, verbose_name="عنوان برنامه")

    class Meta:
        db_table = "lkp_ProgramTitles"


class LookupActivityType(models.Model):
    title = models.CharField(max_length=150, verbose_name="نوع فعالیت")

    class Meta:
        db_table = "lkp_ActivityTypes"


class LookupPlatform(models.Model):
    title = models.CharField(max_length=150, verbose_name="پلتفرم انتشار")

    class Meta:
        db_table = "lkp_Platforms"


class LookupStakeholder(models.Model):
    title = models.CharField(max_length=150, verbose_name="طرف تعامل")

    class Meta:
        db_table = "lkp_Stakeholders"


class LookupInternalUnit(models.Model):
    title = models.CharField(max_length=150, verbose_name="واحد داخلی")
    code = models.CharField(max_length=40, unique=True)

    class Meta:
        db_table = "lkp_InternalUnits"


class LookupCommMethod(models.Model):
    title = models.CharField(max_length=150, verbose_name="نحوه ارتباط")

    class Meta:
        db_table = "lkp_CommMethods"


class LookupExecutionStatus(models.Model):
    title = models.CharField(max_length=120, verbose_name="وضعیت اجرا")
    sort_order = models.PositiveIntegerField(default=1)
    is_closed = models.BooleanField(default=False, verbose_name="توقف شمارش روزهای معطل")

    class Meta:
        db_table = "lkp_ExecutionStatuses"
        ordering = ["sort_order"]


class Employee(models.Model):
    ROLE_CHOICES = [
        ("admin", "مدیر سیستم"),
        ("unit_manager", "مدیر واحد"),
        ("finance", "امور مالی"),
        ("employee", "کارشناس / کارمند"),
    ]
    personnel_code = models.CharField(max_length=40, unique=True)
    full_name = models.CharField(max_length=150)
    job_title = models.CharField(max_length=120)
    internal_unit = models.ForeignKey(LookupInternalUnit, on_delete=models.PROTECT)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="employee")
    is_active = models.BooleanField(default=True)
    telegram_chat_id = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        db_table = "tbl_Employees"


class Contract(models.Model):
    contract_code = models.CharField(max_length=60, unique=True)
    title = models.CharField(max_length=200)
    institution = models.ForeignKey(LookupInstitution, on_delete=models.PROTECT)
    start_date = models.DateField()
    end_date = models.DateField()
    total_amount_rial = models.BigIntegerField(default=0)

    class Meta:
        db_table = "tbl_Contracts"


class Project(models.Model):
    PROJECT_TYPES = [("contractual", "قراردادی"), ("internal", "داخلی شرکت")]
    project_code = models.CharField(max_length=60, unique=True)
    title = models.CharField(max_length=200)
    project_type = models.CharField(max_length=20, choices=PROJECT_TYPES, default="contractual")
    contract = models.ForeignKey(Contract, on_delete=models.SET_NULL, null=True, blank=True)
    institution = models.ForeignKey(LookupInstitution, on_delete=models.PROTECT)
    manager = models.ForeignKey(Employee, on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        db_table = "tbl_Projects"


class ImportBatch(models.Model):
    file_name = models.CharField(max_length=200)
    uploader_personnel_code = models.CharField(max_length=40)
    imported_at = models.DateTimeField(auto_now_add=True)
    new_records_count = models.PositiveIntegerField(default=0)
    duplicate_records_count = models.PositiveIntegerField(default=0)
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "tbl_ImportBatches"


class Activity(models.Model):
    activity_id = models.AutoField(primary_key=True)
    activity_code = models.CharField(max_length=40, unique=True)
    parent_activity = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True, related_name="subtasks")
    gregorian_date = models.DateField()
    shamsi_date = models.CharField(max_length=12, editable=False)
    action_due_date = models.DateField(null=True, blank=True)
    result_due_date = models.DateField(null=True, blank=True)
    completed_date = models.DateField(null=True, blank=True)
    start_time = models.TimeField()
    end_time = models.TimeField()
    duration_formatted = models.CharField(max_length=10, editable=False, default="00:00")
    duration_hours = models.DecimalField(max_digits=6, decimal_places=2, editable=False, default=0)
    pending_days = models.PositiveIntegerField(editable=False, default=0)
    work_description = models.TextField()
    notes = models.TextField(blank=True, default="")
    source_record_uuid = models.UUIDField(default=uuid.uuid4, unique=True)
    import_batch = models.ForeignKey(ImportBatch, on_delete=models.SET_NULL, null=True, blank=True)
    employee = models.ForeignKey(Employee, on_delete=models.PROTECT, related_name="assigned_activities")
    contract = models.ForeignKey(Contract, on_delete=models.SET_NULL, null=True, blank=True)
    project = models.ForeignKey(Project, on_delete=models.PROTECT)
    institution = models.ForeignKey(LookupInstitution, on_delete=models.PROTECT)
    priority = models.ForeignKey(LookupPriority, on_delete=models.PROTECT)
    main_group = models.ForeignKey(LookupMainGroup, on_delete=models.PROTECT)
    category = models.ForeignKey(LookupCategory, on_delete=models.PROTECT)
    program_title = models.ForeignKey(LookupProgramTitle, on_delete=models.PROTECT)
    activity_type = models.ForeignKey(LookupActivityType, on_delete=models.PROTECT)
    platform = models.ForeignKey(LookupPlatform, on_delete=models.PROTECT)
    stakeholder = models.ForeignKey(LookupStakeholder, on_delete=models.PROTECT)
    internal_unit = models.ForeignKey(LookupInternalUnit, on_delete=models.PROTECT)
    comm_method = models.ForeignKey(LookupCommMethod, on_delete=models.PROTECT)
    execution_status = models.ForeignKey(LookupExecutionStatus, on_delete=models.PROTECT)

    class Meta:
        db_table = "tbl_Activities"

    def save(self, *args, **kwargs):
        jd = jdatetime.date.fromgregorian(date=self.gregorian_date)
        self.shamsi_date = jd.strftime("%Y/%m/%d")
        delta = datetime.combine(date.today(), self.end_time) - datetime.combine(date.today(), self.start_time)
        mins = max(0, int(delta.total_seconds() // 60))
        self.duration_formatted = f"{mins // 60:02d}:{mins % 60:02d}"
        self.duration_hours = round(mins / 60, 2)
        ref_end = (self.completed_date or date.today()) if self.execution_status.is_closed else date.today()
        self.pending_days = max(0, (ref_end - self.gregorian_date).days)
        super().save(*args, **kwargs)


class Invoice(models.Model):
    invoice_id = models.AutoField(primary_key=True)
    invoice_number = models.CharField(max_length=60, unique=True)
    invoice_description = models.TextField()
    issue_date = models.DateField()
    action_date = models.DateField(null=True, blank=True)
    payment_date = models.DateField(null=True, blank=True)
    amount_rial = models.BigIntegerField()
    letter_number = models.CharField(max_length=80, blank=True, default="")
    follow_up_notes = models.TextField(blank=True, default="")
    institution = models.ForeignKey(LookupInstitution, on_delete=models.PROTECT)
    project = models.ForeignKey(Project, on_delete=models.PROTECT)
    contract = models.ForeignKey(Contract, on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        db_table = "tbl_Invoices"

    @property
    def total_prepayment(self):
        return self.payments.aggregate(total=Sum("payment_amount_rial"))["total"] or 0

    @property
    def remaining_balance(self):
        return max(0, self.amount_rial - self.total_prepayment)


class InvoicePayment(models.Model):
    payment_id = models.AutoField(primary_key=True)
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="payments")
    payment_date = models.DateField()
    payment_amount_rial = models.BigIntegerField()
    payment_type = models.CharField(max_length=60)
    reference_number = models.CharField(max_length=80, blank=True, default="")
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "tbl_InvoicePayments"
